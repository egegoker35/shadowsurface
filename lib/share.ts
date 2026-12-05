/**
 * Public report links.
 *
 * Outreach is the reason this exists: a scan nobody can open is a scan nobody pays for. The
 * link has to work without an account, so it cannot carry a session — it carries a random
 * token instead, and every link is scoped to one scan, expires, and can be revoked.
 */
import crypto from 'crypto';

/** 16 random bytes as base64url: 22 characters, no padding, URL-safe. */
export function newShareToken(): string {
  return crypto.randomBytes(16).toString('base64url');
}

/** Shape check before a database lookup, so junk paths never touch the database. */
export function looksLikeShareToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{22}$/.test(token);
}

export const SHARE_TTL_DAYS = 30;

export function shareExpiry(from: Date = new Date()): Date {
  return new Date(from.getTime() + SHARE_TTL_DAYS * 24 * 3600 * 1000);
}

export function shareUrl(token: string): string {
  const base = (process.env.APP_URL || 'https://shadowsurface.app').replace(/\/+$/, '');
  return `${base}/r/${token}`;
}
