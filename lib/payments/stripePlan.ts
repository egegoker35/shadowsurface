/**
 * Stripe-specific helpers on top of the shared price catalog.
 *
 * The amounts themselves now live in ./catalog because Paddle reads the same table; this module
 * keeps the names the Stripe routes and tests already import, so the move did not touch them.
 */

export {
  PLAN_PRICES,
  PAID_PLANS,
  isPaidPlan,
  amountCents,
  planLabel,
  type PlanPrice,
} from './catalog';

import { PLAN_PRICES } from './catalog';

/** Kept for the Stripe routes, which were written against this name. */
export const STRIPE_PLANS = PLAN_PRICES;
export const STRIPE_CURRENCY = 'usd';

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
