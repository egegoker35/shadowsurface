import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getUserFromRequest } from '@/lib/auth';
import { rateLimitByIP } from '@/lib/middleware/rateLimit';
import { clientIp } from '@/lib/middleware/security';
import { getStripe, appBaseUrl } from '@/lib/payments/stripe';
import { USDT_ADDRESS_FORMAT_OK } from '@/lib/usdtAddress';
import { amountCents, isPaidPlan, STRIPE_CURRENCY, STRIPE_PLANS } from '@/lib/payments/stripePlan';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Creates a Stripe Checkout Session and returns the hosted page URL.
 *
 * Hosted Checkout is deliberate: no card data ever reaches this application, which keeps the
 * PCI scope at its smallest possible surface, and the payment page is maintained by Stripe.
 */
export async function POST(req: NextRequest) {
  const stripe = getStripe();
  if (!stripe) {
    // 409 rather than 503: the DigitalOcean gateway replaces 5xx responses from the app with
    // its own error page, which would hide this message from the customer.
    return NextResponse.json(
      {
        error: USDT_ADDRESS_FORMAT_OK
          ? 'Card payments are not enabled yet. Pay with USDT on the pricing page instead.'
          : 'Card payments are not available yet. Email destek@shadowsurface.app and the plan is activated manually.',
      },
      { status: 409 }
    );
  }

  try {
    const limit = await rateLimitByIP(clientIp(req.headers), 10, 600, 'checkout').catch(() => ({
      success: true,
    }));
    if (!limit.success) {
      return NextResponse.json({ error: 'Too many checkout attempts. Try again in a few minutes.' }, { status: 429 });
    }

    const body = await req.json().catch(() => ({}));
    const plan = String((body as any).plan || '').trim();
    if (!isPaidPlan(plan)) {
      return NextResponse.json({ error: 'Invalid plan' }, { status: 400 });
    }

    // A signed-in buyer is identified by the session, not by what the form says, so a typo in
    // the email field cannot create a second account next to the one they already use.
    const sessionUser = await getUserFromRequest(req.headers).catch(() => null);
    const providedEmail = String((body as any).email || '').trim().toLowerCase();
    const email = (sessionUser?.email || providedEmail).trim().toLowerCase();

    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'A valid email address is required' }, { status: 400 });
    }

    const cents = amountCents(plan);
    if (!cents) {
      return NextResponse.json({ error: 'Invalid plan' }, { status: 400 });
    }

    // Reuse the Stripe customer when we already know it, so the buyer sees their saved card
    // and the payments land under one customer instead of one per attempt.
    let customerId: string | undefined;
    if (sessionUser?.orgId) {
      const org = await prisma.organization.findUnique({
        where: { id: sessionUser.orgId },
        select: { stripeCustomerId: true },
      });
      customerId = org?.stripeCustomerId || undefined;
    }
    if (!customerId) {
      try {
        const found = await stripe.customers.list({ email, limit: 1 });
        customerId = found.data[0]?.id;
      } catch (e: any) {
        // A restricted key that may create Checkout Sessions but not read customers is still
        // enough to sell: the session simply carries customer_email instead of a customer.
        console.warn('[Stripe Checkout] customer lookup skipped:', e?.message || e);
      }
    }

    const base = appBaseUrl();
    const metadata = { plan, email, orgId: sessionUser?.orgId || '' };

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      // Price built server-side from the plan id: the request never carries an amount.
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: STRIPE_CURRENCY,
            unit_amount: cents,
            product_data: {
              name: STRIPE_PLANS[plan].name,
              description: STRIPE_PLANS[plan].blurb,
            },
          },
        },
      ],
      // Stripe rejects a request that sets both `customer` and `customer_email`.
      ...(customerId ? { customer: customerId } : { customer_email: email }),
      client_reference_id: sessionUser?.orgId || email,
      metadata,
      payment_intent_data: { metadata },
      billing_address_collection: 'auto',
      allow_promotion_codes: false,
      success_url: sessionUser
        ? `${base}/dashboard?payment=success`
        : `${base}/pricing?paid=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/pricing?canceled=1`,
    });

    if (!session.url) {
      return NextResponse.json({ error: 'Stripe did not return a checkout URL' }, { status: 502 });
    }

    return NextResponse.json({ url: session.url, id: session.id });
  } catch (e: any) {
    console.error('[Stripe Checkout]', e?.message || e);
    return NextResponse.json({ error: 'Could not start checkout. Please try again.' }, { status: 500 });
  }
}
