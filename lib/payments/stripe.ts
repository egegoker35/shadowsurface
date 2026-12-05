/**
 * Stripe client, created lazily and only when a usable key exists.
 *
 * Importing this module is safe in any server context: nothing is instantiated until a
 * request actually needs Stripe, so a deployment without keys still boots and serves the
 * rest of the site (card checkout simply reports itself as unavailable).
 *
 * This file must never be imported from a client component — it reads a secret key.
 */
import Stripe from 'stripe';
import { looksLikeSecretKey } from './stripePlan';

const secretKey = (process.env.STRIPE_SECRET_KEY || '').trim();

/** True when card payments can actually be attempted. */
export const stripeConfigured = looksLikeSecretKey(secretKey);

/** Separate flag: receiving webhooks needs its own signing secret. */
export const stripeWebhookConfigured = (process.env.STRIPE_WEBHOOK_SECRET || '').trim().startsWith('whsec_');

let client: Stripe | null = null;

export function getStripe(): Stripe | null {
  if (!stripeConfigured) return null;
  if (!client) {
    client = new Stripe(secretKey, {
      // Retries on network errors only; the SDK never retries a request Stripe answered with
      // an error status, which is what we want for a checkout creation.
      maxNetworkRetries: 2,
      timeout: 20000,
      appInfo: { name: 'ShadowSurface', version: '3.21.0' },
    });
  }
  return client;
}

/** Absolute origin used for checkout redirects; must match the deployed domain. */
export function appBaseUrl(): string {
  return (process.env.APP_URL || 'https://shadowsurface.app').replace(/\/+$/, '');
}
