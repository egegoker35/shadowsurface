import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAID_PLANS,
  STRIPE_PLANS,
  amountCents,
  isPaidPlan,
  looksLikeSecretKey,
  planLabel,
} from '../lib/payments/stripePlan';

test('only paid plans are purchasable', () => {
  for (const plan of ['starter', 'professional', 'enterprise']) {
    assert.equal(isPaidPlan(plan), true, plan);
  }
  for (const plan of ['free', '', 'STARTER', 'admin', 'constructor', '__proto__']) {
    assert.equal(isPaidPlan(plan), false, plan);
  }
});

test('the plan list matches the price table', () => {
  assert.deepEqual([...PAID_PLANS].sort(), ['enterprise', 'professional', 'starter']);
  for (const plan of PAID_PLANS) {
    assert.equal(typeof STRIPE_PLANS[plan].amount, 'number');
    assert.ok(STRIPE_PLANS[plan].amount > 0);
  }
});

test('amounts are converted to the smallest currency unit', () => {
  assert.equal(amountCents('starter'), 9900);
  assert.equal(amountCents('professional'), 49900);
  assert.equal(amountCents('enterprise'), 199900);
  // Unknown plans must return null, never 0: a zero-amount checkout would be free access.
  assert.equal(amountCents('free'), null);
  assert.equal(amountCents('nope'), null);
  assert.equal(amountCents(''), null);
});

test('labels fall back safely', () => {
  assert.equal(planLabel('starter'), 'ShadowSurface Starter');
  assert.equal(planLabel('unknown'), 'ShadowSurface');
});

test('only secret keys enable checkout', () => {
  assert.equal(looksLikeSecretKey('sk_test_51AbCdEfGh1234567890'), true);
  assert.equal(looksLikeSecretKey('sk_live_51AbCdEfGh1234567890'), true);
  assert.equal(looksLikeSecretKey('rk_live_51AbCdEfGh1234567890'), true);
  assert.equal(looksLikeSecretKey('pk_live_51AbCdEfGh1234567890'), false, 'publishable key');
  assert.equal(looksLikeSecretKey('sk_test_short'), false, 'truncated key');
  assert.equal(looksLikeSecretKey('placeholder'), false);
  assert.equal(looksLikeSecretKey(''), false);
  assert.equal(looksLikeSecretKey(undefined), false);
  assert.equal(looksLikeSecretKey(null), false);
});

test('every purchasable plan has a label and a blurb for the Stripe line item', () => {
  for (const plan of PAID_PLANS) {
    assert.ok(STRIPE_PLANS[plan].name.length > 0, plan);
    assert.ok(STRIPE_PLANS[plan].blurb.length > 0, plan);
  }
});
