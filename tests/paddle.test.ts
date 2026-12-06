import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';

import {
  looksLikeApiKey,
  verifyPaddleSignature,
  PADDLE_SIGNATURE_TOLERANCE_SECONDS,
} from '../lib/payments/paddle';
import { PLAN_PRICES, amountCents, isPaidPlan } from '../lib/payments/catalog';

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
