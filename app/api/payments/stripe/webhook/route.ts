import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { prisma } from '@/lib/prisma';
import { getStripe, appBaseUrl } from '@/lib/payments/stripe';
import { amountCents, isPaidPlan } from '@/lib/payments/stripePlan';
import { activatePaidPlan } from '@/lib/payments/activate';
import { sendPlanActivatedEmail } from '@/lib/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Only these events can grant access; anything else is acknowledged and ignored. */
const HANDLED = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);

/**
 * Stripe webhook: the only place a card payment becomes a plan.
 *
 * The browser is never trusted to report a successful payment — the redirect back to the site
 * proves nothing, because anyone can visit that URL. Access is granted here, after Stripe has
 * signed the event and the charged amount has been checked against the price list.
 */
export async function POST(req: NextRequest) {
  const stripe = getStripe();
  const signingSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();

  if (!stripe || !signingSecret.startsWith('whsec_')) {
    console.error('[Stripe] webhook received while card payments are not configured');
    // 503 keeps Stripe retrying once the keys are added, instead of dropping real payments.
    return NextResponse.json({ error: 'Stripe webhook is not configured' }, { status: 503 });
  }

  const signature = req.headers.get('stripe-signature') || '';
  const payload = await req.text();

  let event: Stripe.Event;
  try {
    // Raw body, not parsed JSON: the signature covers the exact bytes Stripe sent.
    event = stripe.webhooks.constructEvent(payload, signature, signingSecret);
  } catch (e: any) {
    console.error('[Stripe] rejected webhook signature:', e?.message || e);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  if (!HANDLED.has(event.type)) {
    return NextResponse.json({ received: true, ignored: event.type });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  const plan = String(session.metadata?.plan || '');

  // Every one of these is a "do not grant access" outcome. They return 200 because retrying
  // cannot fix them, and a retry storm would only hide the real error in the logs.
  if (!isPaidPlan(plan)) {
    console.error('[Stripe] session', session.id, 'carries unusable plan metadata:', plan);
    return NextResponse.json({ received: true, ignored: 'unknown plan' });
  }
  if (session.payment_status !== 'paid') {
    return NextResponse.json({ received: true, ignored: `payment_status=${session.payment_status}` });
  }

  const expected = amountCents(plan);
  const paid = session.amount_total ?? 0;
  if (expected === null || paid < expected) {
    console.error(`[Stripe] amount mismatch on ${session.id}: charged ${paid}, expected ${expected}`);
    return NextResponse.json({ received: true, ignored: 'amount mismatch' });
  }

  const email = String(session.metadata?.email || session.customer_details?.email || '')
    .trim()
    .toLowerCase();
  if (!email.includes('@')) {
    console.error('[Stripe] session', session.id, 'has no usable email');
    return NextResponse.json({ received: true, ignored: 'missing email' });
  }

  try {
    const customerId =
      typeof session.customer === 'string' ? session.customer : session.customer?.id || null;

    const result = await activatePaidPlan({
      email,
      plan,
      amount: paid / 100,
      // Session id as the idempotency key: Stripe may deliver this event more than once.
      reference: `stripe:${session.id}`,
      stripeCustomerId: customerId,
    });

    if (result.status === 'duplicate') {
      return NextResponse.json({ received: true, status: 'duplicate' });
    }

    // Mail failure must not fail the webhook: the plan is already active, and a 5xx would make
    // Stripe retry an event that has nothing left to do.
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
      console.error('[Stripe] activation email failed:', mailError?.message || mailError);
    }

    return NextResponse.json({ received: true, status: 'activated', created: result.created });
  } catch (e: any) {
    // Retryable: Stripe backs off and redelivers. Activation is idempotent.
    console.error('[Stripe] activation failed:', e?.message || e);
    return NextResponse.json({ error: 'Activation failed' }, { status: 500 });
  }
}
