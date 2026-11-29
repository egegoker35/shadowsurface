import { NextRequest, NextResponse } from 'next/server';
import { lookup } from 'dns/promises';
import { runDemoScan } from '@/lib/scanner/demoScanner';
import { rateLimit, rateLimitByIP, refundRateLimit } from '@/lib/middleware/rateLimit';
import { isBlockedTarget, sanitizeTarget, hasSuspiciousInput, clientIp } from '@/lib/middleware/security';
import { isPrivateIp } from '@/lib/middleware/ip';
import { z } from 'zod';

const schema = z.object({
  target: z.string().min(3).max(128).regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.[a-zA-Z]{2,}$/),
});

// The demo runs 800 DNS lookups and up to 15 HTTP analyses per request. Without a ceiling
// a burst of visitors could exhaust the instance's sockets and make the whole site slow.
const MAX_CONCURRENT = 4;
let activeScans = 0;

async function resolvesPublicly(host: string): Promise<boolean> {
  try {
    const records = await Promise.race([
      lookup(host, { all: true }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000)),
    ]);
    return records.some((record) => !isPrivateIp(record.address));
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  let ip = 'unknown';
  try {
    ip = clientIp(req.headers);

    // A loose limiter guards the cheap validation step, so a flood of malformed targets
    // cannot turn this endpoint into a DNS lookup amplifier.
    const guard = await rateLimitByIP(ip, 20, 600, 'demo-check');
    if (!guard.success) {
      return NextResponse.json(
        { error: 'Too many scan requests. Try again in a few minutes.' },
        { status: 429, headers: { 'Retry-After': String(Math.max(30, guard.reset - Math.floor(Date.now() / 1000))) } }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid target domain format' }, { status: 400 });

    const rawTarget = parsed.data.target;
    if (hasSuspiciousInput(rawTarget)) return NextResponse.json({ error: 'Suspicious input detected' }, { status: 400 });

    const target = sanitizeTarget(rawTarget);
    if (isBlockedTarget(target)) return NextResponse.json({ error: 'Target blocked for security' }, { status: 403 });

    // An unresolvable name used to be reported as a clean "LOW risk" result, which is the
    // worst possible answer for a security product: a typo looked like a healthy domain.
    const [apexResolves, wwwResolves] = await Promise.all([
      resolvesPublicly(target),
      resolvesPublicly(`www.${target}`),
    ]);
    if (!apexResolves && !wwwResolves) {
      return NextResponse.json(
        { error: `We could not resolve ${target}. Check the spelling or try the domain's public hostname.` },
        { status: 422 }
      );
    }

    // Only requests that will actually scan consume the demo quota.
    const quota = await rateLimitByIP(ip, 3, 1800, 'demo');
    if (!quota.success) {
      const minutes = Math.max(1, Math.ceil((quota.reset * 1000 - Date.now()) / 60000));
      return NextResponse.json(
        { error: `Free scan limit: 3 scans per 30 minutes per visitor. Try again in ${minutes} min.` },
        { status: 429, headers: { 'Retry-After': String(Math.max(60, quota.reset - Math.floor(Date.now() / 1000))) } }
      );
    }

    const global = await rateLimit('demo:global', 300, 3600);
    if (!global.success) {
      await refundRateLimit(`ip:demo:${ip}`, 1800);
      return NextResponse.json(
        { error: 'The free scanner is at capacity right now. Please try again in a few minutes.' },
        { status: 429, headers: { 'Retry-After': '300' } }
      );
    }

    if (activeScans >= MAX_CONCURRENT) {
      await refundRateLimit(`ip:demo:${ip}`, 1800);
      return NextResponse.json(
        { error: 'The free scanner is busy with other scans. Please try again in a minute.' },
        { status: 429, headers: { 'Retry-After': '60' } }
      );
    }

    activeScans += 1;
    try {
      const result = await runDemoScan(target);
      return NextResponse.json({ status: 'completed', result }, { headers: { 'Cache-Control': 'no-store' } });
    } finally {
      activeScans -= 1;
    }
  } catch (e: any) {
    console.error('[Demo API Error]', e);
    return NextResponse.json({ error: 'Scan request failed. Please try again.' }, { status: 500 });
  }
}

// The demo scan is synchronous: there is no job id to poll. The old GET handler answered
// { status: 'completed' } for any id, telling a caller a scan had finished when nothing ran.
export async function GET() {
  return NextResponse.json({ error: 'Use POST with a target to run a demo scan.' }, { status: 405, headers: { Allow: 'POST' } });
}
