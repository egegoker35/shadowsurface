import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { appBaseUrl } from '@/lib/payments/stripe';
import { activatePaidPlan } from '@/lib/payments/activate';
import { sendPlanActivatedEmail } from '@/lib/email';
import { PLAN_PRICES, amountCents, isPaidPlan } from '@/lib/payments/catalog';
import {
  creemWebhookConfigured,
  planForProductId,
  readCheckoutEvent,
  verifyCreemAmount,
  verifyCreemSignature,
} from '@/lib/payments/creem';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Creem webhook: the only place a Creem payment becomes a plan.
 *
 * The redirect back to `/pricing?paid=1` proves nothing — anyone can type that URL — so access is
 * granted here, after the signature has been verified against the raw body.
 *
 * Three checks guard the plan that gets activated:
 *
 *  1. The signature must be a valid HMAC over the exact bytes Creem sent.
 *  2. The product id must be one we created for a paid plan. A product id is chosen in the Creem
 *     dashboard, never by the buyer, so it is the authoritative statement of what was bought.
 *  3. The amount actually charged must not be below the catalog price for that plan. The product
 *     id is already authoritative; this catches a price edited in the dashboard by mistake.
 *
 * Anything that fails a check is acknowledged with 200 and logged. Retrying cannot turn an event
 * into a payment, and a 5xx here would make Creem redeliver the same unreadable event forever.
 */
export async function POST(req: NextRequest) {
  const secret = (process.env.CREEM_WEBHOOK_SECRET || '').trim();

  if (!creemWebhookConfigured) {
    console.error('[Creem] webhook received while billing is not configured');
    // 503 keeps Creem retrying once the secret is added, instead of dropping real payments.
    return NextResponse.json({ error: 'Creem webhook is not configured' }, { status: 503 });
  }

  // Raw body, not parsed JSON: the signature covers the exact bytes Creem sent.
  const rawBody = await req.text();

  const verified = verifyCreemSignature({
    rawBody,
    signatureHeader: req.headers.get('creem-signature'),
    secret,
  });
  if (!verified.ok) {
    console.error('[Creem] rejected webhook signature:', verified.reason);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  let event: any;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const eventType = String(event?.eventType || event?.event_type || '');
  const eventId = String(event?.id || '');

  // Only a completed checkout grants access. Everything else is acknowledged and ignored so Creem
  // stops retrying it — retrying cannot turn another event type into a payment.
  if (eventType !== 'checkout.completed') {
    return NextResponse.json({ received: true, ignored: eventType || 'unknown event' });
  }

  const parsed = readCheckoutEvent(event);
  if (!parsed) {
    console.error('[Creem] event', eventId, 'has no readable checkout object');
    return NextResponse.json({ received: true, ignored: 'unreadable checkout' });
  }

  // Metadata first (this server wrote it when creating the session), then the product id, which is
  // authoritative when the two disagree.
  const metadataPlan =
    parsed.planFromMetadata && isPaidPlan(parsed.planFromMetadata) ? parsed.planFromMetadata : null;
  const productPlan = planForProductId(parsed.productId);

  if (metadataPlan && productPlan && metadataPlan !== productPlan) {
    console.error(
      '[Creem] plan mismatch on',
      parsed.checkoutId,
      JSON.stringify({ metadataPlan, productPlan })
    );
    return NextResponse.json({ received: true, ignored: 'plan mismatch' });
  }

  const plan = productPlan || metadataPlan;
  if (!plan) {
    console.error(
      '[Creem] checkout',
      parsed.checkoutId,
      'has no known product:',
      parsed.productId || '(none)'
    );
    return NextResponse.json({ received: true, ignored: 'unknown product' });
  }

  // Creem charges the buyer in their own currency, so the order total is often EUR/TRY rather
  // than USD. verifyCreemAmount compares the product's own (USD) price in that case, which is the
  // number a dashboard price edit changes, instead of comparing unlike currencies.
  const expectedCents = amountCents(plan);
  const chargedCents = Math.round(parsed.amount * 100);
  const productPriceCents =
    parsed.productPrice === null ? null : Math.round(parsed.productPrice * 100);
  const verdict = verifyCreemAmount({
    plan,
    chargedCents,
    currency: parsed.currency,
    productPriceCents,
    productCurrency: parsed.productCurrency,
  });
  if (!verdict.ok) {
    console.error(
      `[Creem] ${verdict.reason} on ${parsed.checkoutId}: charged ${chargedCents} ${parsed.currency}, product price ${productPriceCents ?? 'unknown'} ${parsed.productCurrency ?? 'unknown'}, expected ${expectedCents} USD`
    );
    return NextResponse.json({ received: true, ignored: verdict.reason });
  }
  if (chargedCents === 0) {
    // The product id is chosen in the dashboard and cannot be influenced by the buyer, so it is
    // still an authoritative statement of what was bought; refusing here would take the money and
    // grant nothing. Logged so a payload shape change is visible instead of silent.
    console.warn(
      '[Creem] event',
      parsed.checkoutId,
      'carried no amount — activating on the product id alone'
    );
  }

  // Payment rows and the admin views are denominated in USD, so when the buyer was charged in
  // another currency the catalog price is what gets recorded, not the converted total.
  const settledAmount = parsed.currency === 'USD' ? parsed.amount : PLAN_PRICES[plan].amount;
  if (parsed.currency !== 'USD') {
    console.info(
      '[Creem] order',
      parsed.checkoutId,
      `was charged ${chargedCents} ${parsed.currency}; recording the catalog price`,
      settledAmount,
      'USD'
    );
  }

  if (!parsed.email.includes('@')) {
    console.error('[Creem] checkout', parsed.checkoutId, 'has no usable email');
    return NextResponse.json({ received: true, ignored: 'missing email' });
  }

  try {
    const result = await activatePaidPlan({
      email: parsed.email,
      plan,
      amount: settledAmount,
      // Checkout id as the idempotency key: Creem may deliver the same event more than once, and
      // a redelivery must not grant a second period.
      reference: `creem:${parsed.checkoutId}`,
    });

    if (result.status === 'duplicate') {
      return NextResponse.json({ received: true, status: 'duplicate' });
    }

    console.info(
      '[Billing] plan activated',
      JSON.stringify({
        reference: `creem:${parsed.checkoutId}`,
        email: parsed.email,
        plan,
        amount: settledAmount,
        chargedAmount: parsed.amount,
        chargedCurrency: parsed.currency,
        created: result.created,
        expiresAt: result.expiresAt,
      })
    );

    // Mail failure must not fail the webhook: the plan is already active, and a 5xx would make
    // Creem retry an event that has nothing left to do.
    try {
      let setPasswordUrl: string | undefined;
      if (result.created) {
        const token = crypto.randomBytes(32).toString('hex');
        await prisma.passwordResetToken.create({
          data: { email: parsed.email, token, expiresAt: new Date(Date.now() + 3600_000) },
        });
        setPasswordUrl = `${appBaseUrl()}/reset-password?token=${token}`;
      }
      await sendPlanActivatedEmail(parsed.email, plan, setPasswordUrl);
    } catch (mailError: any) {
      console.error('[Creem] activation email failed:', mailError?.message || mailError);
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
    console.error('[Creem] activation failed:', e?.message || e);
    return NextResponse.json({ error: 'Activation failed' }, { status: 500 });
  }
}
