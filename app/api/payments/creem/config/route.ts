import { NextResponse } from 'next/server';
import { creemCheckoutReady, creemSellablePlans } from '@/lib/payments/creem';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Tells the pricing page whether card checkout can be opened, and for which plans.
 *
 * Only public values leave this route: no API key, no webhook secret. `enabled` is false until the
 * key, the webhook secret and at least one product id are all present, which is the difference
 * between a button that works and a button that takes money without a plan behind it.
 *
 * `plans` is listed even while `enabled` is false, so the configured products can be checked
 * from outside without opening checkout.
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
