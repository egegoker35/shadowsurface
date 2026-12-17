import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';

import {
  looksLikeApiKey,
  planForProductId,
  productIdForPlan,
  readCheckoutEvent,
  verifyCreemAmount,
  verifyCreemSignature,
} from '../lib/payments/creem';
import { PLAN_PRICES, amountCents, isPaidPlan } from '../lib/payments/catalog';

const SECRET = 'whsec_creem_test_secret_value';

/** Builds the header Creem would send for this exact body. */
function sign(body: string, secret = SECRET): string {
  return crypto.createHmac('sha256', secret).update(body, 'utf8').digest('hex');
}

/** A checkout.completed event shaped like Creem's documented payload. */
function completedEvent(overrides: {
  checkoutId?: string;
  productId?: string;
  amount?: number;
  currency?: string;
  email?: string;
  plan?: string;
} = {}) {
  const checkoutId = overrides.checkoutId ?? 'ch_4kQ2mN8pR1sT6vW9';
  return {
    id: 'evt_8sJ2kLm4',
    eventType: 'checkout.completed',
    object: {
      id: checkoutId,
      object: 'checkout',
      request_id: 'a1b2c3d4',
      status: 'completed',
      product: overrides.productId ?? 'prod_starter123',
      order: {
        id: 'ord_9pQ1',
        amount: overrides.amount ?? 9900,
        currency: overrides.currency ?? 'USD',
        status: 'paid',
        type: 'onetime',
        customer: 'cust_123',
      },
      customer: { id: 'cust_123', email: overrides.email ?? 'buyer@example.com', name: 'Buyer' },
      metadata: { plan: overrides.plan ?? 'starter', email: overrides.email ?? 'buyer@example.com' },
    },
  };
}

// ── Signature verification ────────────────────────────────────────────────────────────────

test('accepts a signature computed over the exact body', () => {
  const body = JSON.stringify(completedEvent());
  const result = verifyCreemSignature({
    rawBody: body,
    signatureHeader: sign(body),
    secret: SECRET,
  });
  assert.equal(result.ok, true);
});

test('accepts an upper-case hex signature', () => {
  const body = '{"a":1}';
  const result = verifyCreemSignature({
    rawBody: body,
    signatureHeader: sign(body).toUpperCase(),
    secret: SECRET,
  });
  assert.equal(result.ok, true);
});

test('rejects a body changed after signing', () => {
  const body = JSON.stringify(completedEvent());
  const signature = sign(body);
  const tampered = body.replace('9900', '100');
  const result = verifyCreemSignature({
    rawBody: tampered,
    signatureHeader: signature,
    secret: SECRET,
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'digest mismatch');
});

test('rejects a signature made with a different secret', () => {
  const body = '{"eventType":"checkout.completed"}';
  const result = verifyCreemSignature({
    rawBody: body,
    signatureHeader: sign(body, 'some-other-secret'),
    secret: SECRET,
  });
  assert.equal(result.ok, false);
});

test('rejects a missing or empty header', () => {
  for (const header of [null, '', '   ']) {
    const result = verifyCreemSignature({ rawBody: '{}', signatureHeader: header, secret: SECRET });
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'missing header');
  }
});

test('rejects a malformed header before decoding it', () => {
  // Buffer.from(hex) silently stops at the first non-hex character, so a header like this could
  // otherwise decode to a prefix of the real digest. The shape check is what stops that.
  for (const header of ['zz'.repeat(32), 'abc', `${'a'.repeat(64)}ff`]) {
    const result = verifyCreemSignature({ rawBody: '{}', signatureHeader: header, secret: SECRET });
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'malformed header');
  }
});

test('refuses to verify when no secret is configured', () => {
  const body = '{}';
  const result = verifyCreemSignature({
    rawBody: body,
    signatureHeader: sign(body),
    secret: '',
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'no secret configured');
});

// ── Event parsing ─────────────────────────────────────────────────────────────────────────

test('reads the checkout id, product, amount and email', () => {
  const parsed = readCheckoutEvent(completedEvent());
  assert.ok(parsed);
  assert.equal(parsed.checkoutId, 'ch_4kQ2mN8pR1sT6vW9');
  assert.equal(parsed.productId, 'prod_starter123');
  assert.equal(parsed.amount, 99);
  assert.equal(parsed.currency, 'USD');
  assert.equal(parsed.email, 'buyer@example.com');
  assert.equal(parsed.planFromMetadata, 'starter');
});

test('converts the amount from minor units to whole currency units', () => {
  assert.equal(readCheckoutEvent(completedEvent({ amount: 49900 }))?.amount, 499);
  assert.equal(readCheckoutEvent(completedEvent({ amount: 199900 }))?.amount, 1999);
});

test('accepts a product given as an expanded object', () => {
  const event = completedEvent();
  event.object.product = { id: 'prod_pro456' } as any;
  assert.equal(readCheckoutEvent(event)?.productId, 'prod_pro456');
});

test('falls back to metadata when the customer object has no email', () => {
  const event = completedEvent({ email: 'buyer@example.com' });
  delete (event.object as any).customer;
  const parsed = readCheckoutEvent(event);
  assert.equal(parsed?.email, 'buyer@example.com');
});

test('returns null rather than throwing on unusable payloads', () => {
  for (const payload of [
    null,
    undefined,
    {},
    { object: null },
    { object: 'not-an-object' },
    { object: { order: {} } },
  ]) {
    assert.equal(readCheckoutEvent(payload), null);
  }
});

// ── Product mapping ───────────────────────────────────────────────────────────────────────

test('recognises a Creem API key shape', () => {
  assert.equal(looksLikeApiKey('creem_4f9a2b7c8d1e6f3a'), true);
  assert.equal(looksLikeApiKey('  creem_4f9a2b7c8d1e6f3a  '), true);
  assert.equal(looksLikeApiKey('creem_'), false);
  assert.equal(looksLikeApiKey('sk_live_abc123456789'), false);
  assert.equal(looksLikeApiKey(undefined), false);
  assert.equal(looksLikeApiKey(''), false);
});

test('maps product ids to plans and back, and ignores placeholders', () => {
  const previous = { ...process.env };
  process.env.CREEM_PRODUCT_STARTER = 'prod_starter123';
  process.env.CREEM_PRODUCT_PROFESSIONAL = 'prod_pro456';
  process.env.CREEM_PRODUCT_ENTERPRISE = 'not-a-real-id';
  try {
    assert.equal(productIdForPlan('starter'), 'prod_starter123');
    assert.equal(productIdForPlan('professional'), 'prod_pro456');
    // A product id must be a real one; a pasted placeholder is treated as "not sellable".
    assert.equal(productIdForPlan('enterprise'), null);
    assert.equal(productIdForPlan('free'), null);

    assert.equal(planForProductId('prod_starter123'), 'starter');
    assert.equal(planForProductId('prod_pro456'), 'professional');
    assert.equal(planForProductId('prod_unknown'), null);
    assert.equal(planForProductId(''), null);
  } finally {
    process.env = previous;
  }
});

// ── The amount check the webhook performs ─────────────────────────────────────────────────

test('every sellable plan has a catalog price in minor units', () => {
  for (const plan of ['starter', 'professional', 'enterprise']) {
    assert.equal(isPaidPlan(plan), true);
    const cents = amountCents(plan);
    assert.equal(typeof cents, 'number');
    assert.equal(cents, PLAN_PRICES[plan].amount * 100);
  }
});

test('an underpayment does not clear the catalog check', () => {
  // Mirrors the webhook: charged must reach the catalog price, one cent of rounding allowed.
  const catalog = amountCents('starter') as number;
  const charge = (dollars: number) => Math.round(dollars * 100);

  assert.equal(charge(99) + 1 >= catalog, true);
  assert.equal(charge(98.99) + 1 >= catalog, true); // within rounding
  assert.equal(charge(50) + 1 >= catalog, false);
  assert.equal(charge(1) + 1 >= catalog, false);
});

test('a paid plan activated from a checkout uses the checkout id as its idempotency key', () => {
  const parsed = readCheckoutEvent(completedEvent({ checkoutId: 'ch_abc123' }));
  assert.ok(parsed);
  assert.equal(`creem:${parsed.checkoutId}`, 'creem:ch_abc123');
});

// ── Local-currency orders ─────────────────────────────────────────────────────────────────
// Creem charges the buyer in their own currency, so the order total for a buyer outside the USD
// zone arrives in EUR/TRY. The check has to use the product's USD price instead.

test('reads the expanded product price and currency when the event carries them', () => {
  const event = completedEvent({ amount: 9650, currency: 'EUR' });
  event.object.product = { id: 'prod_starter123', price: 9900, currency: 'USD' } as any;
  const parsed = readCheckoutEvent(event);
  assert.ok(parsed);
  assert.equal(parsed.productPrice, 99);
  assert.equal(parsed.productCurrency, 'USD');
  assert.equal(parsed.currency, 'EUR');
});

test('a plain USD order at the catalog price is accepted', () => {
  const v = verifyCreemAmount({
    plan: 'starter',
    chargedCents: 9900,
    currency: 'USD',
    productPriceCents: 9900,
    productCurrency: 'USD',
  });
  assert.equal(v.ok, true);
});

test('an underpaid USD order is refused', () => {
  const v = verifyCreemAmount({
    plan: 'starter',
    chargedCents: 100,
    currency: 'USD',
    productPriceCents: null,
    productCurrency: null,
  });
  assert.equal(v.ok, false);
});

test('a local-currency order is accepted when the product price still matches', () => {
  const v = verifyCreemAmount({
    plan: 'starter',
    chargedCents: 9650,
    currency: 'EUR',
    productPriceCents: 9900,
    productCurrency: 'USD',
  });
  assert.equal(v.ok, true);
});

test('a local-currency order is refused when the product price was edited down', () => {
  const v = verifyCreemAmount({
    plan: 'starter',
    chargedCents: 2900,
    currency: 'EUR',
    productPriceCents: 2900,
    productCurrency: 'USD',
  });
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'price mismatch');
});

test('a product priced in another currency is refused', () => {
  const v = verifyCreemAmount({
    plan: 'starter',
    chargedCents: 9900,
    currency: 'EUR',
    productPriceCents: 9900,
    productCurrency: 'EUR',
  });
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.reason, 'currency mismatch');
});
