import { NextResponse } from 'next/server';
import { BILLING_CURRENCY } from '@/lib/payments/catalog';
import {
  paddleApiBase,
  paddleCheckoutReady,
  paddleClientToken,
  paddlePriceId,
  paddleSellablePlans,
} from '@/lib/payments/paddle';

export const dynamic = 'force-dynamic';

/**
 * Tells the pricing page whether Paddle checkout can be opened, and with which price ids.
 *
 * Everything returned here is public: a client-side token and price ids are shown to the browser
 * during a normal checkout anyway. The API key and webhook secret stay on the server.
 *
 * Reading this at runtime rather than baking it into the build means adding the keys later turns
 * checkout on with the next page load, without a rebuild or a redeploy.
 */
export async function GET() {
  const ready = paddleCheckoutReady;
  const plans = ready ? paddleSellablePlans() : [];

  return NextResponse.json(
    {
      // A token without configured price ids is not usable: the button would open an empty
      // checkout. Report not-ready in that case instead of a checkout that fails on click.
      enabled: ready && plans.length > 0,
      provider: 'paddle',
      currency: BILLING_CURRENCY,
      sandbox: paddleApiBase().includes('sandbox'),
      clientToken: ready ? paddleClientToken() : '',
      prices: plans.map((p) => ({
        plan: p.id,
        priceId: paddlePriceId(p.id),
        amount: p.amount,
        name: p.name,
      })),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
