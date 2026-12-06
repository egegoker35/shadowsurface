import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { appBaseUrl } from '@/lib/payments/stripe';
import { activatePaidPlan } from '@/lib/payments/activate';
import { sendPlanActivatedEmail } from '@/lib/email';
import { PLAN_PRICES, amountCents } from '@/lib/payments/catalog';
import {
  fetchPaddleTransaction,
  paddleWebhookConfigured,
  planForPriceIds,
  verifyPaddleSignature,
} from '@/lib/payments/paddle';
import { paddleIpRanges, paddleSourceVerdict } from '@/lib/payments/paddleIps';
import { clientIp, isCloudflareIp } from '@/lib/middleware/ip';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Paddle webhook: the only place a Paddle payment becomes a plan.
 *
 * The browser is never trusted to report a successful payment. The redirect back to the site
 * proves nothing — anyone can visit that URL — so access is granted here, after the signature has
 * been verified and the transaction has been re-read from Paddle's API.
 *
 * Two checks guard the plan that gets activated:
 *
 *  1. The price id in the transaction must be one we created for a paid plan. A price id cannot
 *     be chosen by the buyer, so this is the authoritative statement of what was bought.
 *  2. The amount actually charged must not be below the catalog price for that plan. The price id
 *     is already authoritative; this catches a mis-configured price in the dashboard.
 */
export async function POST(req: NextRequest) {
  const secret = (process.env.PADDLE_WEBHOOK_SECRET || '').trim();

  if (!paddleWebhookConfigured) {
    console.error('[Paddle] webhook received while billing is not configured');
    // 503 keeps Paddle retrying once the secret is added, instead of dropping real payments.
    return NextResponse.json({ error: 'Paddle webhook is not configured' }, { status: 503 });
  }

  // Cheap gate first: a request from an address Paddle does not use costs one comparison instead
  // of an HMAC over the body and a lookup against the payment API. Only a positive mismatch is
  // rejected here; when the published list cannot be read, the signature below still decides.
  const sourceIp = clientIp(req.headers);
  const verdict = paddleSourceVerdict(sourceIp, await paddleIpRanges());
  if (verdict === 'denied') {
    // A proxy edge in the deny path means the real client address could not be recovered, so the
    // mismatch says nothing about Paddle. Denying here would reject every genuine notification —
    // a silent stop on all card payments — so the gate steps aside and the signature decides.
    if (isCloudflareIp(sourceIp)) {
      console.warn('[Paddle] source address resolved to a proxy edge; skipping the address gate');
    } else {
      console.error(
        '[Paddle] notification rejected: source address is not in Paddle\'s published ranges',
        sourceIp.replace(/\d+$/, 'x')
      );
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  // Raw body, not parsed JSON: the signature covers the exact bytes Paddle sent.
  const rawBody = await req.text();

  const verified = verifyPaddleSignature({
    rawBody,
    signatureHeader: req.headers.get('paddle-signature'),
    secret,
  });
  if (!verified.ok) {
    console.error('[Paddle] rejected webhook signature:', verified.reason);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  let event: any;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const eventType = String(event?.event_type || '');
  const eventId = String(event?.event_id || '');

  // Only a completed transaction grants access. Everything else is acknowledged and ignored so
  // Paddle stops retrying it — retrying cannot turn another event type into a payment.
  if (eventType !== 'transaction.completed') {
    return NextResponse.json({ received: true, ignored: eventType || 'unknown event' });
  }

  const transactionId = String(event?.data?.id || '');
  if (!/^txn_[a-z0-9]{20,}$/i.test(transactionId)) {
    console.error('[Paddle] event', eventId, 'has no usable transaction id:', transactionId);
    return NextResponse.json({ received: true, ignored: 'missing transaction id' });
  }

  try {
    // Re-read from the API. The webhook body is signed, but it is still a copy: the amount and
    // status that decide access should come from the source of truth.
    const transaction = await fetchPaddleTransaction(transactionId);
    if (!transaction) {
      console.error('[Paddle] could not load transaction', transactionId);
      // Retryable: Paddle backs off and redelivers, and the lookup may have been a transient 5xx.
      return NextResponse.json({ error: 'Transaction lookup failed' }, { status: 500 });
    }

    if (transaction.status !== 'completed') {
      return NextResponse.json({ received: true, ignored: `status=${transaction.status}` });
    }

    const plan = planForPriceIds(transaction.priceIds);
    if (!plan) {
      console.error('[Paddle] transaction', transactionId, 'has no known price:', transaction.priceIds);
      return NextResponse.json({ received: true, ignored: 'unknown price' });
    }

    const expected = amountCents(plan);
    if (expected === null || transaction.total < expected) {
      console.error(
        `[Paddle] amount mismatch on ${transactionId}: charged ${transaction.total}, expected ${expected}`
      );
      return NextResponse.json({ received: true, ignored: 'amount mismatch' });
    }

    const email = String(transaction.email || event?.data?.customer?.email || '')
      .trim()
      .toLowerCase();
    if (!email.includes('@')) {
      console.error('[Paddle] transaction', transactionId, 'has no usable email');
      return NextResponse.json({ received: true, ignored: 'missing email' });
    }

    const result = await activatePaidPlan({
      email,
      plan,
      // Paddle reports in minor units; the payment record stores whole currency units.
      amount: transaction.total / 100,
      // Transaction id as the idempotency key: Paddle may deliver the same event more than once.
      reference: `paddle:${transaction.id}`,
      stripeCustomerId: transaction.customerId,
    });

    if (result.status === 'duplicate') {
      return NextResponse.json({ received: true, status: 'duplicate' });
    }

    // One line per activation, with the payment it came from and the period it produced. Payment
    // support questions are "why does this account expire then", and without this the answer had
    // to be reconstructed from the transaction list and guesswork.
    console.info(
      '[Billing] plan activated',
      JSON.stringify({
        reference: `paddle:${transaction.id}`,
        email,
        plan,
        amount: transaction.total / 100,
        created: result.created,
        expiresAt: result.expiresAt,
      })
    );

    // Mail failure must not fail the webhook: the plan is already active, and a 5xx would make
    // Paddle retry an event that has nothing left to do.
    try {
      let setPasswordUrl: string | undefined;
      if (result.created) {
        const token = crypto.randomBytes(32).toString('hex');
        await prisma.passwordResetToken.create({
          data: { email, token, expiresAt: new Date(Date.now() + 3600_000) },
        });
        setPasswordUrl = `${appBaseUrl()}/reset-password?token=${token}`;
      }
      await sendPlanActivatedEmail(email, plan, setPasswordUrl);
    } catch (mailError: any) {
      console.error('[Paddle] activation email failed:', mailError?.message || mailError);
    }

    return NextResponse.json({
      received: true,
      status: 'activated',
      plan,
      label: PLAN_PRICES[plan]?.name,
      created: result.created,
      expiresAt: result.expiresAt,
    });
  } catch (e: any) {
    console.error('[Paddle] activation failed:', e?.message || e);
    return NextResponse.json({ error: 'Activation failed' }, { status: 500 });
  }
}
