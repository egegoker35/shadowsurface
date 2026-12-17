/**
 * Creem integration.
 *
 * Creem is the merchant of record: it is the seller on the customer's statement, it calculates and
 * remits sales tax and VAT worldwide, and it pays out the balance. That is the property that
 * matters here — the business is registered in Türkiye, and the card processors that will open an
 * account for it are merchant-of-record providers rather than raw gateways.
 *
 * Unlike a hosted-overlay provider, Creem hands back a URL and the browser navigates to it. That is
 * simpler from this side: no client SDK, no public token, no overlay script in the path of a page
 * most visitors only read.
 *
 * Everything is inert until the keys exist. Importing this module in a deployment without Creem
 * configuration is safe: nothing is requested and the pricing page reports card checkout as
 * unavailable instead of rendering a button that fails on click.
 *
 * This file must never be imported from a client component — it reads a secret API key.
 */
import crypto from 'crypto';
import { PLAN_PRICES, amountCents, isPaidPlan } from './catalog';

const apiKey = (process.env.CREEM_API_KEY || '').trim();
const webhookSecret = (process.env.CREEM_WEBHOOK_SECRET || '').trim();

/**
 * Creem keys are prefixed `creem_`. Checking the shape turns a pasted placeholder or a truncated
 * copy into a clear "not configured yet" instead of a failed API call in the middle of somebody's
 * checkout, which is the worst possible place to discover a bad credential.
 */
export function looksLikeApiKey(key: string | undefined | null): boolean {
  if (!key) return false;
  return /^creem_[A-Za-z0-9_-]{8,}$/.test(key.trim());
}

export const creemConfigured = looksLikeApiKey(apiKey);

/** Receiving webhooks needs its own secret, which Creem issues per webhook endpoint. */
export const creemWebhookConfigured = webhookSecret.length > 10;

/**
 * Plan id -> Creem product id.
 *
 * Products are created in the Creem dashboard, not through the API: a product carries the price
 * and the one-time/recurring mode, and the dashboard is where the account review looks at it. The
 * ids live in the environment so a re-created product does not need a code change.
 */
const PRODUCT_ENV: Record<string, string> = {
  starter: 'CREEM_PRODUCT_STARTER',
  professional: 'CREEM_PRODUCT_PROFESSIONAL',
  enterprise: 'CREEM_PRODUCT_ENTERPRISE',
};

export function productIdForPlan(plan: string): string | null {
  const envKey = PRODUCT_ENV[plan];
  if (!envKey) return null;
  const value = (process.env[envKey] || '').trim();
  return value.startsWith('prod_') ? value : null;
}

/**
 * Reverse lookup, used by the webhook. The product id is the authoritative statement of what was
 * bought: it is chosen in the dashboard, never by the buyer, and the browser cannot influence it.
 */
export function planForProductId(productId: string): string | null {
  if (!productId) return null;
  for (const plan of Object.keys(PRODUCT_ENV)) {
    if (productIdForPlan(plan) === productId) return plan;
  }
  return null;
}

/** The plans that can actually be sold right now, for the pricing page to render. */
export function creemSellablePlans(): Array<{
  plan: string;
  productId: string;
  amount: number;
  currency: string;
  name: string;
}> {
  return Object.keys(PRODUCT_ENV)
    .filter((plan) => isPaidPlan(plan) && productIdForPlan(plan))
    .map((plan) => ({
      plan,
      productId: productIdForPlan(plan) as string,
      amount: PLAN_PRICES[plan].amount,
      currency: 'USD',
      name: PLAN_PRICES[plan].name,
    }));
}

/**
 * Card checkout opens only when the whole loop can work: a key to create the session, at least
 * one plan mapped to a product id, and the webhook secret that turns a paid checkout into a plan.
 *
 * Without the secret the button would take real money and the webhook would answer 503, so the
 * buyer would wait on a retry queue for a plan nobody granted. Prices and product ids are wired
 * first in a normal setup; requiring all three means the button never appears before the
 * activation path behind it is live.
 */
export const creemCheckoutReady =
  creemConfigured && creemWebhookConfigured && creemSellablePlans().length > 0;

function creemApiBase(): string {
  // Creem runs two separate APIs: a key issued in test mode is only valid against test-api, and a
  // live key only against api. The prefix is the only signal available here, and calling the wrong
  // host fails the request outright rather than silently charging in the wrong mode.
  return apiKey.startsWith('creem_test_') ? 'https://test-api.creem.io' : 'https://api.creem.io';
}

/**
 * Creates a hosted checkout session and returns the URL to redirect to.
 *
 * `metadata` carries the plan and the email on purpose. The webhook's job is to grant access to a
 * known address and plan, and reading those from a field this server wrote is more reliable than
 * walking a provider-specific customer object whose shape can change.
 *
 * The amount is never sent from the browser: `product_id` fixes the price on Creem's side, and the
 * webhook re-checks the charged amount against the catalog before activating anything.
 */
export async function createCreemCheckout(opts: {
  plan: string;
  email: string;
  successUrl: string;
  requestId: string;
}): Promise<{ ok: true; url: string; id: string } | { ok: false; reason: string }> {
  const productId = productIdForPlan(opts.plan);
  if (!productId) return { ok: false, reason: 'plan-not-sellable' };

  const payload: Record<string, unknown> = {
    product_id: productId,
    request_id: opts.requestId,
    units: 1,
    metadata: { plan: opts.plan, email: opts.email },
    success_url: opts.successUrl,
  };
  if (opts.email) payload.customer = { email: opts.email };

  try {
    const res = await fetch(`${creemApiBase()}/v1/checkouts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });

    const data: any = await res.json().catch(() => null);
    if (!res.ok) {
      // The response body can name a misconfigured product, which is the useful part of a failure.
      console.error('[Creem] checkout creation failed', res.status, data?.message || data?.error || '');
      return { ok: false, reason: `http-${res.status}` };
    }

    const url = data?.checkout_url;
    if (typeof url !== 'string' || !/^https?:\/\//.test(url)) {
      console.error('[Creem] checkout response had no usable url');
      return { ok: false, reason: 'no-checkout-url' };
    }
    return { ok: true, url, id: String(data?.id || '') };
  } catch (e: any) {
    console.error('[Creem] checkout request failed:', e?.message || e);
    return { ok: false, reason: 'network' };
  }
}

/**
 * Verifies the `creem-signature` header.
 *
 * The header is the bare lowercase hex HMAC-SHA256 of the raw request body, keyed with the webhook
 * secret — no timestamp, no prefix, nothing else signed. The raw bytes matter: re-serialising the
 * parsed JSON changes key order and whitespace and the comparison then fails for a genuine event.
 *
 * The shape check before the comparison is deliberate. `Buffer.from(x, 'hex')` silently stops at
 * the first non-hex character, so a malformed header could otherwise decode to a prefix of the real
 * digest and a length-mismatched compare would be the only thing rejecting it.
 */
export function verifyCreemSignature(opts: {
  rawBody: string;
  signatureHeader: string | null;
  secret: string;
}): { ok: boolean; reason?: string } {
  const secret = (opts.secret || '').trim();
  if (!secret) return { ok: false, reason: 'no secret configured' };

  const received = (opts.signatureHeader || '').trim().toLowerCase();
  if (!received) return { ok: false, reason: 'missing header' };
  if (!/^[0-9a-f]{64}$/.test(received)) return { ok: false, reason: 'malformed header' };

  const expected = crypto.createHmac('sha256', secret).update(opts.rawBody, 'utf8').digest();
  const got = Buffer.from(received, 'hex');
  if (expected.length !== got.length) return { ok: false, reason: 'length mismatch' };

  return crypto.timingSafeEqual(expected, got) ? { ok: true } : { ok: false, reason: 'digest mismatch' };
}

export type CreemCheckoutSummary = {
  checkoutId: string;
  productId: string;
  /** Order amount in whole units of `currency` — the currency the buyer was charged in. */
  amount: number;
  currency: string;
  /** The product's own price in whole units, when the event carries the expanded product. */
  productPrice: number | null;
  /** The currency the product is priced in (the dashboard currency), when present. */
  productCurrency: string | null;
  email: string;
  planFromMetadata: string | null;
};

/**
 * Reads the parts of a `checkout.completed` event that decide access.
 *
 * Returns null rather than throwing on anything unexpected, so the caller can acknowledge the
 * delivery and log it instead of retrying an event it will never be able to read.
 */
export function readCheckoutEvent(event: any): CreemCheckoutSummary | null {
  const checkout = event?.object;
  if (!checkout || typeof checkout !== 'object') return null;

  const checkoutId = String(checkout.id || '').trim();
  if (!checkoutId) return null;

  const productField = checkout.product;
  const productId =
    typeof productField === 'string'
      ? productField
      : String(productField?.id || '').trim();

  // checkout.completed carries the product expanded. Its price is the number the dashboard shows,
  // in the product's own currency — the field a price edit would change, and the one that stays
  // comparable with the USD catalog when the buyer was charged in their local currency.
  const productIsObject = !!productField && typeof productField === 'object';
  const productPriceRaw = productIsObject ? Number(productField.price) : NaN;
  const productPrice =
    Number.isFinite(productPriceRaw) && productPriceRaw > 0 ? productPriceRaw / 100 : null;
  const productCurrency =
    productIsObject && productField.currency ? String(productField.currency).toUpperCase() : null;

  const order = checkout.order || {};
  const amountMinor = Number(order.amount ?? order.amount_paid ?? order.amount_due ?? 0);

  const email = String(checkout.customer?.email || checkout.metadata?.email || '')
    .trim()
    .toLowerCase();

  const planFromMetadata = checkout.metadata?.plan ? String(checkout.metadata.plan) : null;

  return {
    checkoutId,
    productId,
    amount: Number.isFinite(amountMinor) ? amountMinor / 100 : 0,
    currency: String(order.currency || 'USD').toUpperCase(),
    productPrice,
    productCurrency,
    email,
    planFromMetadata,
  };
}

export type CreemAmountVerdict =
  | { ok: true }
  | { ok: false; reason: 'amount mismatch' | 'currency mismatch' | 'price mismatch' };

/**
 * Decides whether the money that moved matches the plan about to be granted.
 *
 * Creem charges the buyer in their own currency — it holds an FX quote per checkout — so for a
 * buyer outside the USD zone the order total arrives in EUR, TRY or similar. Comparing that with
 * the USD catalog price would be comparing unlike numbers and would reject every genuine payment.
 *
 * What stays comparable is the product's own price, which Creem includes as an expanded object on
 * checkout.completed: a price edited in the dashboard by mistake changes that field and is still
 * caught. When the order is in USD the order total is checked as before.
 */
export function verifyCreemAmount(opts: {
  plan: string;
  chargedCents: number;
  currency: string;
  productPriceCents: number | null;
  productCurrency: string | null;
}): CreemAmountVerdict {
  const expected = amountCents(opts.plan);
  if (expected === null) return { ok: false, reason: 'amount mismatch' };

  // A product priced in another currency cannot be compared with the USD catalog at all.
  if (opts.productCurrency && opts.productCurrency !== 'USD') {
    return { ok: false, reason: 'currency mismatch' };
  }

  const productPriceOk =
    opts.productPriceCents === null || opts.productPriceCents + 1 >= expected;

  if (opts.currency === 'USD') {
    const orderOk = !(opts.chargedCents > 0 && opts.chargedCents + 1 < expected);
    if (!orderOk || !productPriceOk) return { ok: false, reason: 'amount mismatch' };
    return { ok: true };
  }

  // Local-currency order: the total is in the buyer's currency, so the expanded product price is
  // the USD comparison that still holds. Without it, the product id remains the authority.
  if (opts.productPriceCents !== null && !productPriceOk) {
    return { ok: false, reason: 'price mismatch' };
  }
  return { ok: true };
}
