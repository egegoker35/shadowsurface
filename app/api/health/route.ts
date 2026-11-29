import { NextResponse } from 'next/server';
import { redis } from '@/lib/redis';
import { prisma } from '@/lib/prisma';
import pkg from '@/package.json';

export const dynamic = 'force-dynamic';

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

  try {
    await redis.ping();
    checks.redis = 'ok';
  } catch (e: any) {
    console.error('[Health] redis check failed:', e?.message || e);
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
