import { NextResponse } from 'next/server';
import { stripeConfigured } from '@/lib/payments/stripe';
import { PAID_PLANS, STRIPE_CURRENCY, STRIPE_PLANS } from '@/lib/payments/stripePlan';

export const dynamic = 'force-dynamic';

/**
 * Tells the pricing page whether card checkout is available, and at what price.
 *
 * This exists so the browser never needs a build-time public env var: if the secret key is
 * added later, the next page load enables the card option without a rebuild. Nothing here is
 * sensitive — it is the same price list the page already displays.
 */
export async function GET() {
  return NextResponse.json(
    {
      enabled: stripeConfigured,
      currency: STRIPE_CURRENCY.toUpperCase(),
      plans: stripeConfigured
        ? PAID_PLANS.map((id) => ({
            id,
            amount: STRIPE_PLANS[id].amount,
            name: STRIPE_PLANS[id].name,
          }))
        : [],
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
