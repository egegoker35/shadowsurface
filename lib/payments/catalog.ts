/**
 * What a plan costs, independent of who collects the money.
 *
 * This table is the single source of truth for price, and it is server-side only. The browser
 * sends a plan id; the server maps it to an amount here. A checkout created from a
 * client-supplied amount is the classic way to buy the $1,999 plan for $1.
 *
 * It lives apart from any provider module because two of them read it: the webhook that grants
 * access checks that what was actually charged matches the plan about to be activated, and the
 * checkout route needs the same numbers. Both must agree, so neither owns a copy.
 *
 * A plan is sold as one 30-day period, matching how the USDT flow and lib/plans.ts already work:
 * there is no auto-renewing subscription, so nothing silently rebills a customer.
 */

export const BILLING_CURRENCY = 'USD';

export type PlanPrice = {
  /** Whole currency units, as shown on the pricing page. */
  amount: number;
  name: string;
  blurb: string;
};

export const PLAN_PRICES: Record<string, PlanPrice> = {
  starter: {
    amount: 99,
    name: 'ShadowSurface Starter',
    blurb: '30 days · 5 scans/hour, 20/month · 1 user',
  },
  professional: {
    amount: 499,
    name: 'ShadowSurface Professional',
    blurb: '30 days · 20 scans/hour, 200/month · 5 users',
  },
  enterprise: {
    amount: 1999,
    name: 'ShadowSurface Enterprise',
    blurb: '30 days · 100 scans/hour, unlimited/month · unlimited users',
  },
};

export const PAID_PLANS = Object.keys(PLAN_PRICES);

/** `free` and unknown strings are not purchasable, so they must never reach a provider. */
export function isPaidPlan(plan: string): boolean {
  return Object.prototype.hasOwnProperty.call(PLAN_PRICES, plan);
}

/** Amount in the smallest currency unit (cents), or null for a plan that cannot be sold. */
export function amountCents(plan: string): number | null {
  const entry = PLAN_PRICES[plan];
  return entry ? Math.round(entry.amount * 100) : null;
}

export function planLabel(plan: string): string {
  return PLAN_PRICES[plan]?.name ?? 'ShadowSurface';
}
