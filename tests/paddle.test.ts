import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';

import {
  looksLikeApiKey,
  looksLikeLiveKey,
  verifyPaddleSignature,
  paddlePriceId,
  paddleSellablePlans,
  planForPriceIds,
  PADDLE_SIGNATURE_TOLERANCE_SECONDS,
} from '../lib/payments/paddle';
import { PLAN_PRICES, amountCents, isPaidPlan } from '../lib/payments/catalog';
import { paddleSourceVerdict } from '../lib/payments/paddleIps';

const SECRET = 'pdl_ntfset_test_secret_value';

/** Builds the header Paddle would send for this body at this time. */
function sign(body: string, ts: number, secret = SECRET): string {
  const h1 = crypto.createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex');
  return `ts=${ts};h1=${h1}`;
}

test('a correctly signed webhook is accepted', () => {
  const body = JSON.stringify({ event_type: 'transaction.completed', data: { id: 'txn_01h8' } });
  const ts = 1_700_000_000;
  const result = verifyPaddleSignature({
    rawBody: body,
    signatureHeader: sign(body, ts),
    secret: SECRET,
    nowSeconds: ts,
  });
  assert.equal(result.ok, true);
});

test('a body altered after signing is rejected', () => {
  const body = JSON.stringify({ event_type: 'transaction.completed', data: { id: 'txn_01h8' } });
  const ts = 1_700_000_000;
  const header = sign(body, ts);
  const tampered = body.replace('transaction.completed', 'transaction.refunded');
  const result = verifyPaddleSignature({
    rawBody: tampered,
    signatureHeader: header,
    secret: SECRET,
    nowSeconds: ts,
  });
  assert.equal(result.ok, false);
});

test('a signature made with a different secret is rejected', () => {
  const body = '{"a":1}';
  const ts = 1_700_000_000;
  const result = verifyPaddleSignature({
    rawBody: body,
    signatureHeader: sign(body, ts, 'pdl_ntfset_someone_elses_secret'),
    secret: SECRET,
    nowSeconds: ts,
  });
  assert.equal(result.ok, false);
});

test('a replayed old webhook is rejected', () => {
  const body = '{"a":1}';
  const ts = 1_700_000_000;
  const result = verifyPaddleSignature({
    rawBody: body,
    signatureHeader: sign(body, ts),
    secret: SECRET,
    // Well past the tolerance window: without this check a captured body stays valid forever.
    nowSeconds: ts + PADDLE_SIGNATURE_TOLERANCE_SECONDS + 60,
  });
  assert.equal(result.ok, false);
  assert.match(result.ok === false ? result.reason : '', /tolerance/);
});

test('malformed and missing headers are rejected without throwing', () => {
  const cases = ['', 'garbage', 'ts=notanumber;h1=abc', 'h1=abc', 'ts=1700000000', 'ts=;h1='];
  for (const header of cases) {
    const result = verifyPaddleSignature({
      rawBody: '{}',
      signatureHeader: header,
      secret: SECRET,
      nowSeconds: 1_700_000_000,
    });
    assert.equal(result.ok, false, `expected rejection for ${JSON.stringify(header)}`);
  }
});

test('an empty secret never verifies', () => {
  const body = '{}';
  const ts = 1_700_000_000;
  const result = verifyPaddleSignature({
    rawBody: body,
    signatureHeader: sign(body, ts, ''),
    secret: '',
    nowSeconds: ts,
  });
  assert.equal(result.ok, false);
});

test('only a live key may open a checkout', () => {
  // A sandbox key in production is an open door: Paddle publishes its test card, and completing a
  // sandbox transaction fires the same signed notification that grants a real plan.
  assert.equal(looksLikeLiveKey('pdl_live_apikey_01h8abcdefghij'), true);
  for (const notLive of [
    'pdl_sdbx_apikey_01h8abcdefghij',
    'pdl_sandbox_apikey_01h8abcdefghij',
    '',
    undefined,
    null,
    'sk_live_abc12345',
  ]) {
    assert.equal(looksLikeLiveKey(notLive), false, String(notLive));
  }
});

test('api keys are recognised by prefix', () => {
  assert.equal(looksLikeApiKey('pdl_live_apikey_01h8abcdefghij'), true);
  assert.equal(looksLikeApiKey('pdl_sdbx_apikey_01h8abcdefghij'), true);
  // A Stripe key, a publishable placeholder or an empty string must not enable checkout.
  for (const bad of ['', undefined, null, 'sk_live_abc12345', 'pdl_live_', 'paddle_live_key']) {
    assert.equal(looksLikeApiKey(bad), false, String(bad));
  }
});

test('the catalog is the single source of the amount', () => {
  assert.deepEqual(Object.keys(PLAN_PRICES).sort(), ['enterprise', 'professional', 'starter']);
  assert.equal(amountCents('starter'), 9900);
  assert.equal(amountCents('enterprise'), 199900);
  assert.equal(amountCents('free'), null);
  assert.equal(isPaidPlan('__proto__'), false);
});

// The price ids below are the sandbox prices this product actually sells. They are public values
// (the browser receives them through /api/payments/paddle/config), and pinning them in a test is
// what proves a real transaction is mapped to the plan the customer bought rather than a guess.
const SANDBOX_PRICE = {
  starter: 'pri_01m95hwjbhtdy546vy9k1qmjb6',
  professional: 'pri_01m95hzvtzt5pe3adt4njc674d',
  enterprise: 'pri_01m95j0zh2mq8bqpzk0ak8tasp',
};

test('each configured price id resolves to its own plan', () => {
  process.env.PADDLE_PRICE_STARTER = SANDBOX_PRICE.starter;
  process.env.PADDLE_PRICE_PROFESSIONAL = SANDBOX_PRICE.professional;
  process.env.PADDLE_PRICE_ENTERPRISE = SANDBOX_PRICE.enterprise;
  try {
    for (const [plan, priceId] of Object.entries(SANDBOX_PRICE)) {
      assert.equal(paddlePriceId(plan), priceId, plan);
      assert.equal(planForPriceIds([priceId]), plan, plan);
    }
    // The config endpoint advertises exactly what the webhook can activate; a plan missing from
    // this list is one a customer can pay for but never receive.
    assert.deepEqual(
      paddleSellablePlans().map((p) => p.id).sort(),
      ['enterprise', 'professional', 'starter']
    );
  } finally {
    delete process.env.PADDLE_PRICE_STARTER;
    delete process.env.PADDLE_PRICE_PROFESSIONAL;
    delete process.env.PADDLE_PRICE_ENTERPRISE;
  }
});

test('a price id we did not create grants nothing', () => {
  process.env.PADDLE_PRICE_STARTER = SANDBOX_PRICE.starter;
  try {
    assert.equal(planForPriceIds(['pri_01someoneelsesprice000000']), null);
    assert.equal(planForPriceIds([]), null);
    // Another tenant's price must not match by prefix either.
    assert.equal(planForPriceIds(['pri_01m95hwjbhtdy546vy9k1qmjb']), null);
  } finally {
    delete process.env.PADDLE_PRICE_STARTER;
  }
});

test('a transaction carrying several plans grants the most valuable one', () => {
  process.env.PADDLE_PRICE_STARTER = SANDBOX_PRICE.starter;
  process.env.PADDLE_PRICE_PROFESSIONAL = SANDBOX_PRICE.professional;
  process.env.PADDLE_PRICE_ENTERPRISE = SANDBOX_PRICE.enterprise;
  try {
    assert.equal(
      planForPriceIds([SANDBOX_PRICE.starter, SANDBOX_PRICE.enterprise]),
      'enterprise'
    );
    assert.equal(planForPriceIds([SANDBOX_PRICE.starter, SANDBOX_PRICE.professional]), 'professional');
  } finally {
    delete process.env.PADDLE_PRICE_STARTER;
    delete process.env.PADDLE_PRICE_PROFESSIONAL;
    delete process.env.PADDLE_PRICE_ENTERPRISE;
  }
});

test('a placeholder in the environment is not treated as a price', () => {
  process.env.PADDLE_PRICE_STARTER = 'pri_paste_your_price_here';
  try {
    assert.equal(paddlePriceId('starter'), null);
    assert.equal(planForPriceIds(['pri_paste_your_price_here']), null);
  } finally {
    delete process.env.PADDLE_PRICE_STARTER;
  }
});

// The address gate is a filter, not an authentication mechanism: it exists to drop traffic that
// obviously is not Paddle before the HMAC runs. Its most important property is the direction of
// its failure. Rejecting a real notification costs a customer their plan; accepting a forged one
// costs nothing, because the signature check still has to pass.
const PADDLE_RANGES = ['34.237.20.0/24', '52.0.0.0/8', '2600:1f18::/32'];

test('an address inside a published range is allowed', () => {
  assert.equal(paddleSourceVerdict('34.237.20.7', PADDLE_RANGES), 'allowed');
  assert.equal(paddleSourceVerdict('52.10.20.30', PADDLE_RANGES), 'allowed');
});

test('an address outside every published range is denied', () => {
  assert.equal(paddleSourceVerdict('203.0.113.9', PADDLE_RANGES), 'denied');
  assert.equal(paddleSourceVerdict('34.237.21.7', PADDLE_RANGES), 'denied');
});

test('an IPv4-mapped address is matched as IPv4', () => {
  // Node reports a proxied connection as ::ffff:a.b.c.d; treating that as IPv6 would skip the
  // check entirely and turn the gate into a no-op behind a proxy.
  assert.equal(paddleSourceVerdict('::ffff:34.237.20.7', PADDLE_RANGES), 'allowed');
  assert.equal(paddleSourceVerdict('::ffff:203.0.113.9', PADDLE_RANGES), 'denied');
});

test('an empty or unavailable range list never denies', () => {
  // This is the outage case: Paddle's IP endpoint is unreachable. Letting the request continue to
  // the signature check is correct; rejecting it would drop a paying customer's activation.
  assert.equal(paddleSourceVerdict('203.0.113.9', []), 'unknown');
  assert.equal(paddleSourceVerdict('203.0.113.9', null as any), 'unknown');
  assert.equal(paddleSourceVerdict(null, PADDLE_RANGES), 'unknown');
  assert.equal(paddleSourceVerdict('', PADDLE_RANGES), 'unknown');
});

test('an unparsed IPv6 address is left to the signature check', () => {
  assert.equal(paddleSourceVerdict('2001:db8::1', PADDLE_RANGES), 'unknown');
  assert.equal(paddleSourceVerdict('2600:1f18::', PADDLE_RANGES), 'allowed');
});

test('a /0 range matches everything and a /32 matches exactly one address', () => {
  assert.equal(paddleSourceVerdict('8.8.8.8', ['0.0.0.0/0']), 'allowed');
  assert.equal(paddleSourceVerdict('34.237.20.7', ['34.237.20.7/32']), 'allowed');
  assert.equal(paddleSourceVerdict('34.237.20.8', ['34.237.20.7/32']), 'denied');
});

test('malformed input is not treated as a mismatch', () => {
  for (const ip of ['not-an-ip', '999.1.1.1', '1.2.3']) {
    const verdict = paddleSourceVerdict(ip, PADDLE_RANGES);
    assert.equal(verdict, 'unknown', ip);
  }
});
