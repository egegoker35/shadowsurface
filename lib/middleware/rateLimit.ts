import { redis } from '@/lib/redis';

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

// Per-instance counters used only when Redis is unreachable. Without this an outage in the
// limiter turned every guarded endpoint into a 500 instead of a rate-limited response.
const memoryBuckets = new Map<string, { count: number; reset: number }>();

export async function rateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const now = Math.floor(Date.now() / 1000);
  const windowKey = Math.floor(now / windowSeconds);
  const redisKey = `rate:${key}:${windowKey}`;
  const reset = (windowKey + 1) * windowSeconds;

  try {
    const pipeline = redis.pipeline();
    pipeline.incr(redisKey);
    pipeline.expire(redisKey, windowSeconds);

    const results = await pipeline.exec();
    const current = Number(results?.[0]?.[1]) || 1;

    return {
      success: current <= maxRequests,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - current),
      reset,
    };
  } catch (err) {
    console.error('[rateLimit] Redis unavailable, using in-memory window:', (err as Error).message);
    const entry = memoryBuckets.get(redisKey);
    const count = entry && entry.reset > now ? entry.count + 1 : 1;
    memoryBuckets.set(redisKey, { count, reset });
    if (memoryBuckets.size > 5000) {
      memoryBuckets.forEach((v, k) => { if (v.reset <= now) memoryBuckets.delete(k); });
    }
    return {
      success: count <= maxRequests,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - count),
      reset,
    };
  }
}

/**
 * Per-IP limiter, scoped by endpoint.
 *
 * Without a scope every caller shared one bucket: three demo requests from an address
 * consumed the same counter that guards admin login, so ordinary use could lock an
 * operator out of the console (and a shared proxy address made it worse).
 */
export async function rateLimitByIP(
  ip: string,
  maxRequests = 10,
  windowSeconds = 60,
  scope = 'general'
): Promise<RateLimitResult> {
  return rateLimit(`ip:${scope}:${ip}`, maxRequests, windowSeconds);
}

/** Per-user limiter, scoped so one feature cannot consume another feature's quota. */
export async function rateLimitByUser(
  userId: string,
  maxRequests = 50,
  windowSeconds = 60,
  scope = 'general'
): Promise<RateLimitResult> {
  return rateLimit(`user:${scope}:${userId}`, maxRequests, windowSeconds);
}

/**
 * Reads a counter without incrementing it.
 *
 * Used for per-account login lockouts: an attempt is only recorded after the password
 * is known to be wrong, so a legitimate sign-in never consumes the account's budget.
 */
export async function peekRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const now = Math.floor(Date.now() / 1000);
  const windowKey = Math.floor(now / windowSeconds);
  const redisKey = `rate:${key}:${windowKey}`;
  const reset = (windowKey + 1) * windowSeconds;

  let current = 0;
  try {
    current = Number(await redis.get(redisKey)) || 0;
  } catch (err) {
    console.error('[peekRateLimit] Redis unavailable, using in-memory window:', (err as Error).message);
    const entry = memoryBuckets.get(redisKey);
    current = entry && entry.reset > now ? entry.count : 0;
  }

  return {
    success: current < maxRequests,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - current),
    reset,
  };
}

/** Records one failed attempt against a counter. */
export async function recordRateLimitHit(key: string, windowSeconds: number): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const windowKey = Math.floor(now / windowSeconds);
  const redisKey = `rate:${key}:${windowKey}`;
  const reset = (windowKey + 1) * windowSeconds;

  try {
    const pipeline = redis.pipeline();
    pipeline.incr(redisKey);
    pipeline.expire(redisKey, windowSeconds);
    await pipeline.exec();
  } catch {
    const entry = memoryBuckets.get(redisKey);
    const count = entry && entry.reset > now ? entry.count + 1 : 1;
    memoryBuckets.set(redisKey, { count, reset });
  }
}

/**
 * Gives back one request slot.
 *
 * A typo in a target name must not consume a visitor's demo quota; the slot is refunded
 * after validation fails instead of charging the visitor for a request that never scanned.
 */
export async function refundRateLimit(key: string, windowSeconds: number): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const windowKey = Math.floor(now / windowSeconds);
  const redisKey = `rate:${key}:${windowKey}`;
  const reset = (windowKey + 1) * windowSeconds;

  try {
    const current = Number(await redis.get(redisKey)) || 0;
    if (current > 0) {
      // A plain DECR on a key that expired between the increment and the refund would
      // create a permanent -1 key, so the counter always keeps the window's TTL.
      const pipeline = redis.pipeline();
      pipeline.decr(redisKey);
      pipeline.expire(redisKey, windowSeconds);
      const result = await pipeline.exec();
      if ((Number(result?.[0]?.[1]) || 0) <= 0) await redis.del(redisKey);
    }
  } catch {
    const entry = memoryBuckets.get(redisKey);
    if (entry && entry.reset > now && entry.count > 0) {
      memoryBuckets.set(redisKey, { count: entry.count - 1, reset });
    }
  }
}

export async function rateLimitByEndpoint(
  ip: string,
  endpoint: string,
  maxRequests = 5,
  windowSeconds = 60
): Promise<RateLimitResult> {
  return rateLimit(`ep:${endpoint}:${ip}`, maxRequests, windowSeconds);
}

export async function slidingWindowRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<RateLimitResult> {
  const now = Date.now();
  const windowStart = now - windowMs;
  const redisKey = `sw:${key}`;

  // Remove old entries
  await redis.zremrangebyscore(redisKey, 0, windowStart);
  // Count current
  const current = await redis.zcard(redisKey);
  // Add current request
  await redis.zadd(redisKey, now, `${now}:${Math.random()}`);
  // Set expiry on the key
  await redis.pexpire(redisKey, windowMs);

  return {
    success: current < maxRequests,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - current - 1),
    reset: Math.floor((now + windowMs) / 1000),
  };
}
