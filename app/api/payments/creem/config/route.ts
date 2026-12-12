import { NextResponse } from 'next/server';
import { creemCheckoutReady, creemSellablePlans } from '@/lib/payments/creem';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Tells the pricing page whether card checkout can be opened, and for which plans.
 *
 * Only public values leave this route: no API key, no webhook secret. `enabled` is false when the
 * key is missing or no plan has a product id yet, which is the difference between a button that
 * works and a button that fails after the customer has already decided to pay.
 *
 * Never cached: the answer changes the moment the environment does, and a stale "disabled" would
 * keep card payments hidden long after they started working.
 */
export async function GET() {
  const plans = creemSellablePlans();
  return NextResponse.json(
    {
      enabled: creemCheckoutReady,
      provider: 'creem',
      currency: 'USD',
      plans: plans.map((p) => ({ plan: p.plan, amount: p.amount, name: p.name })),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
