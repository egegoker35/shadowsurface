/**
 * Paddle Billing integration.
 *
 * Paddle is the merchant of record: it appears as the seller on the customer's statement, it
 * calculates and remits sales tax and VAT worldwide, and it pays out monthly. That is the reason
 * this provider was chosen over Stripe, which cannot open an account for a business registered
 * in Türkiye.
 *
 * Everything here is inert until the keys exist. Importing this module in a deployment with no
 * Paddle configuration is safe: nothing is requested, and the pricing page simply reports card
 * checkout as unavailable.
 *
 * This file must never be imported from a client component — it reads a secret API key.
 */
import crypto from 'crypto';
import { PLAN_PRICES, amountCents, isPaidPlan, type PlanPrice } from './catalog';

const apiKey = (process.env.PADDLE_API_KEY || '').trim();

/**
 * Paddle keys are prefixed `pdl_live_` or `pdl_sdbx_`, followed by a role segment, so the real
 * shape is `pdl_live_apikey_01h8...` — underscores appear after the environment prefix, not just
 * before it. Checking the shape turns a pasted placeholder into a clear "not configured yet"
 * instead of a failed API call in the middle of someone's checkout.
 */
export function looksLikeApiKey(key: string | undefined | null): boolean {
  if (!key) return false;
  return /^pdl_(live|sdbx|sandbox)_[A-Za-z0-9_]{10,}$/.test(key.trim());
}

export const paddleConfigured = looksLikeApiKey(apiKey);

/**
 * Whether the configured key is a live one.
 *
 * This gates the checkout, not the API. A sandbox key in production is worse than no key: the
 * checkout opens, Paddle's test card is publicly documented, and the notification endpoint grants a
 * real plan when it completes. Anyone who found the pricing page could take the $1,999 plan for
 * free with 4242 4242 4242 4242. Sandbox is for verification before launch, never for a live site.
 */
export function looksLikeLiveKey(key: string | undefined | null): boolean {
  if (!key) return false;
  return /^pdl_live_/.test(key.trim());
}

export const paddleIsLive = looksLikeLiveKey(apiKey);

/** Receiving webhooks needs its own secret, which Paddle issues per notification destination. */
export const paddleWebhookConfigured = (process.env.PADDLE_WEBHOOK_SECRET || '').trim().length > 10;

/** Sandbox keys must talk to the sandbox API; a live key to production. */
export function paddleApiBase(): string {
  return apiKey.includes('sdbx') || apiKey.includes('sandbox')
    ? 'https://sandbox-api.paddle.com'
    : 'https://api.paddle.com';
}

/**
 * The browser needs Paddle's client-side token (`live_...` / `test_...`), which is public and
 * distinct from the API key. It cannot be derived from the server key, so it has its own value.
 */
export function paddleClientToken(): string {
  return (process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN || '').trim();
}

export const paddleCheckoutReady =
  paddleConfigured && paddleIsLive && paddleClientToken().length > 10;

/**
 * Plan id -> Paddle price id. Prices are created in the Paddle dashboard, not through the API:
 * a price carries the currency and the billing cycle, and Paddle will not let it be changed
 * after creation without replacing it entirely.
 */
const PRICE_ENV: Record<string, string> = {
  starter: 'PADDLE_PRICE_STARTER',
  professional: 'PADDLE_PRICE_PROFESSIONAL',
  enterprise: 'PADDLE_PRICE_ENTERPRISE',
};

/** Paddle price ids look like `pri_01h...`. */
function looksLikePriceId(value: string | undefined | null): boolean {
  return !!value && /^pri_[a-z0-9]{20,}$/i.test(value.trim());
}

export function paddlePriceId(plan: string): string | null {
  if (!isPaidPlan(plan)) return null;
  // Read per call rather than at import time: the same build runs against sandbox and live price
  // ids, and the mapping has to follow the process environment, not the module's load order.
  const value = process.env[PRICE_ENV[plan]];
  return looksLikePriceId(value) ? value!.trim() : null;
}

/** Plans that are both in the catalog and mapped to a real Paddle price. */
export function paddleSellablePlans(): Array<{ id: string; amount: number; name: string }> {
  return Object.keys(PLAN_PRICES)
    .filter((plan) => paddlePriceId(plan))
    .map((plan) => ({
      id: plan,
      amount: (PLAN_PRICES[plan] as PlanPrice).amount,
      name: (PLAN_PRICES[plan] as PlanPrice).name,
    }));
}

export const PADDLE_SIGNATURE_TOLERANCE_SECONDS = 5 * 60;

/**
 * Verifies a Paddle webhook signature.
 *
 * The header looks like `ts=1671552777;h1=<hex>`, and the signed payload is `${ts}:${rawBody}`
 * — the raw bytes, not re-serialised JSON, because JSON.stringify would not reproduce the
 * exact bytes Paddle signed and every verification would fail.
 *
 * The timestamp is checked as well as the digest: without it, a captured webhook body stays
 * valid forever and can be replayed to grant a plan a second time.
 */
export function verifyPaddleSignature(opts: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  secret: string;
  nowSeconds?: number;
}): { ok: true } | { ok: false; reason: string } {
  const header = (opts.signatureHeader || '').trim();
  if (!header) return { ok: false, reason: 'missing signature header' };
  if (!opts.secret) return { ok: false, reason: 'missing webhook secret' };

  let ts = '';
  const digests: string[] = [];
  for (const part of header.split(';')) {
    const [k, v] = part.split('=');
    if (!k || !v) continue;
    if (k.trim() === 'ts') ts = v.trim();
    else if (k.trim() === 'h1') digests.push(v.trim());
  }

  if (!ts || digests.length === 0) return { ok: false, reason: 'malformed signature header' };
  if (!/^\d+$/.test(ts)) return { ok: false, reason: 'non-numeric timestamp' };

  const now = opts.nowSeconds ?? Math.floor(Date.now() / 1000);
  const age = Math.abs(now - Number(ts));
  if (age > PADDLE_SIGNATURE_TOLERANCE_SECONDS) {
    return { ok: false, reason: `timestamp outside tolerance (${age}s)` };
  }

  const expected = crypto
    .createHmac('sha256', opts.secret)
    .update(`${ts}:${opts.rawBody}`)
    .digest('hex');

  // Compare against every digest offered, in constant time. Paddle can send more than one during
  // a secret rotation, and a plain === on hex strings leaks timing information.
  for (const digest of digests) {
    const a = Buffer.from(digest, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return { ok: true };
  }
  return { ok: false, reason: 'digest mismatch' };
}

export type PaddleTransaction = {
  id: string;
  status: string;
  customerId: string | null;
  email: string | null;
  /** Minor units, e.g. cents. */
  total: number;
  currency: string;
  customData: Record<string, unknown> | null;
  priceIds: string[];
};

/**
 * Reads a transaction back from Paddle.
 *
 * The webhook body is enough to know that something happened, but not enough to trust the
 * amount: it is re-read from the API so a forged or truncated payload cannot grant a plan the
 * customer did not pay for.
 */
export async function fetchPaddleTransaction(transactionId: string): Promise<PaddleTransaction | null> {
  if (!paddleConfigured) return null;
  if (!/^txn_[a-z0-9]{20,}$/i.test(transactionId)) return null;

  const res = await fetch(`${paddleApiBase()}/transactions/${encodeURIComponent(transactionId)}`, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    console.error('[Paddle] transaction lookup failed:', res.status);
    return null;
  }

  const body = (await res.json().catch(() => null)) as any;
  const data = body?.data;
  if (!data) return null;

  const items: any[] = Array.isArray(data.items) ? data.items : [];
  return {
    id: String(data.id || transactionId),
    status: String(data.status || ''),
    customerId: data.customer_id ? String(data.customer_id) : null,
    email: data.custom_data?.email ? String(data.custom_data.email) : null,
    total: Number(data.details?.totals?.total ?? data.details?.totals?.grand_total ?? 0),
    currency: String(data.currency_code || ''),
    customData: data.custom_data && typeof data.custom_data === 'object' ? data.custom_data : null,
    priceIds: items.map((i) => String(i?.price?.id || '')).filter(Boolean),
  };
}

/**
 * Which plan a set of Paddle price ids belongs to, or null when none of them is ours.
 *
 * A transaction can carry more than one line item, and the buyer is entitled to the best of them.
 * Matching the first plan in catalog order would hand an enterprise customer a starter plan if a
 * stray starter line ever slipped into the same transaction, so the most valuable match wins.
 */
export function planForPriceIds(priceIds: string[]): string | null {
  const wanted = new Set(priceIds.map((p) => p.trim()));
  let best: string | null = null;
  for (const plan of Object.keys(PLAN_PRICES)) {
    const id = paddlePriceId(plan);
    if (!id || !wanted.has(id)) continue;
    if (best === null || (amountCents(plan) ?? 0) > (amountCents(best) ?? 0)) best = plan;
  }
  return best;
}
