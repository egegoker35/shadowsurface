import { NextResponse } from 'next/server';
import { redis } from '@/lib/redis';
import { prisma } from '@/lib/prisma';
import pkg from '@/package.json';

export const dynamic = 'force-dynamic';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Pings Redis with a short grace period.
 *
 * The client fails fast while it reconnects (enableOfflineQueue is false so a Redis hiccup never
 * stalls a login), and the managed instance closes idle connections, so a ping that lands inside
 * that reconnect window rejects even though the dependency answers a moment later. Retrying for
 * up to ~1.5s keeps one transient rejection from turning the health endpoint into a 503 — which
 * App Platform rewrites to a 504 error page for the caller. A real outage still fails the check.
 */
async function redisPingWithin(ms: number): Promise<boolean> {
  const deadline = Date.now() + ms;
  for (;;) {
    try {
      await redis.ping();
      return true;
    } catch (e: any) {
      if (Date.now() >= deadline) {
        console.error('[Health] redis check failed:', e?.message || e);
        return false;
      }
      await sleep(100);
    }
  }
}

export async function GET() {
  const checks: Record<string, string> = {};
  let status = 200;

  // Health is public. Returning the driver's message published connection strings and
  // query fragments to anyone (and to uptime monitors) the moment a dependency failed.
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = 'ok';
  } catch (e: any) {
    console.error('[Health] database check failed:', e?.message || e);
    checks.database = 'error';
    status = 503;
  }

  if (await redisPingWithin(1500)) {
    checks.redis = 'ok';
  } else {
    checks.redis = 'error';
    status = 503;
  }

  return NextResponse.json(
    {
      status: status === 200 ? 'ok' : 'degraded',
      version: pkg.version,
      timestamp: new Date().toISOString(),
      checks,
    },
    { status }
  );
}
