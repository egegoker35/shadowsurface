/**
 * Server-side price table for card payments.
 *
 * The amount is never taken from the request. The browser sends a plan id and the server
 * maps it to a price here, because a checkout created from a client-supplied amount is the
 * classic way to buy the $1,999 plan for $1. The same table is used by the webhook to check
 * that what Stripe actually charged matches the plan that is about to be activated.
 *
 * A plan is sold as one 30-day period, matching how the USDT flow and lib/plans.ts already
 * work: there is no auto-renewing subscription, so nothing silently rebills a customer.
 */

export const STRIPE_CURRENCY = 'usd';

export type PaidPlan = {
  amount: number;
  name: string;
  blurb: string;
};

export const STRIPE_PLANS: Record<string, PaidPlan> = {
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

export const PAID_PLANS = Object.keys(STRIPE_PLANS);

/** `free` and unknown strings are not purchasable, so they must never reach Stripe. */
export function isPaidPlan(plan: string): boolean {
  return Object.prototype.hasOwnProperty.call(STRIPE_PLANS, plan);
}

/** Amount in the smallest currency unit (cents), or null for a plan that cannot be sold. */
export function amountCents(plan: string): number | null {
  const entry = STRIPE_PLANS[plan];
  return entry ? Math.round(entry.amount * 100) : null;
}

export function planLabel(plan: string): string {
  return STRIPE_PLANS[plan]?.name ?? 'ShadowSurface';
}

/**
 * Only a real-looking secret key enables checkout. A publishable key in this variable, or a
 * pasted placeholder, would otherwise fail deep inside the SDK with an unhelpful error; the
 * format check turns that into a clear "not configured yet" message instead.
 * Restricted keys (`rk_`) are accepted: they are the recommended way to scope a server key.
 */
export function looksLikeSecretKey(key: string | undefined | null): boolean {
  if (!key) return false;
  return /^(sk|rk)_(test|live)_[A-Za-z0-9]{8,}$/.test(key.trim());
}
