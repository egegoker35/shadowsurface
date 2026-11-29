import Redis from 'ioredis';

export const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  // Rate limiting is the main Redis consumer and it sits in front of every login, scan and
  // demo request. With the default offline queue a Redis outage left each request waiting
  // on reconnect attempts for ~20 seconds before the in-memory fallback ran, so a cache
  // hiccup became a full-site stall. Fail fast and let the fallback answer instead.
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  connectTimeout: 3000,
  retryStrategy: (times) => Math.min(times * 200, 2000),
  enableReadyCheck: true,
  reconnectOnError: (err) => {
    const targetErrors = ['READONLY', 'ETIMEDOUT', 'ECONNREFUSED'];
    return targetErrors.some((e) => err.message.includes(e));
  },
});

redis.on('error', (err) => {
  console.error('[Redis Error]', err.message);
});

redis.on('connect', () => {
  console.log('[Redis] Connected');
});
