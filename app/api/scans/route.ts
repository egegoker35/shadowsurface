import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getUserFromRequest, isReadOnly } from '@/lib/auth';
import { rateLimitByUser } from '@/lib/middleware/rateLimit';
import { isBlockedTarget, sanitizeTarget, hasSuspiciousInput } from '@/lib/middleware/security';
import { z } from 'zod';
import { configForPlan, effectivePlan, minimumPlanForType, VALID_SCAN_TYPES } from '@/lib/plans';
import { startScanExecution } from '@/lib/scanRunner';
import { targetIsCovered } from '@/lib/domains';

const createSchema = z.object({
  target: z.string().min(3).max(512),
  scanType: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest(req.headers);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (isReadOnly(user)) return NextResponse.json({ error: 'Read-only account' }, { status: 403 });

    const org = await prisma.organization.findUnique({ where: { id: user.orgId } });
    // A lapsed subscription is treated as free until it is renewed.
    const plan = effectivePlan(org);
    const config = configForPlan(plan);

    const body = await req.json().catch(() => ({}));
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid target' }, { status: 400 });

    const rawTarget = parsed.data.target.trim();
    const scanType = (parsed.data.scanType || 'full').toLowerCase();

    if (!VALID_SCAN_TYPES.includes(scanType)) {
      return NextResponse.json({ error: 'Invalid scan type' }, { status: 400 });
    }
    if (!config.allowedTypes.includes(scanType)) {
      const required = minimumPlanForType(scanType);
      return NextResponse.json(
        { error: `${scanType} scan is not included in the ${plan} plan. It requires ${required.charAt(0).toUpperCase() + required.slice(1)}. Upgrade at /pricing` },
        { status: 403 }
      );
    }

    const targets = rawTarget.split(',').map((t: string) => t.trim()).filter(Boolean);
    if (targets.length > config.bulkDomains) {
      return NextResponse.json({ error: `Bulk scan limited to ${config.bulkDomains} domain(s) on ${plan} plan. Upgrade at /pricing` }, { status: 403 });
    }

    // Validate EVERY target (bulk scans must not bypass security checks on secondary domains)
    for (const t of targets) {
      if (hasSuspiciousInput(t)) return NextResponse.json({ error: 'Suspicious input' }, { status: 400 });
      const st = sanitizeTarget(t);
      if (isBlockedTarget(st)) return NextResponse.json({ error: 'Target blocked' }, { status: 403 });
    }

    // Client workspaces require proof of ownership: only domains (and their subdomains)
    // that published the TXT record may be scanned.
    if (org?.requireDomainVerification) {
      const verified = await prisma.domain.findMany({
        where: { orgId: user.orgId, verified: true },
        select: { domain: true },
      });
      const allowed = verified.map((d) => d.domain);
      if (allowed.length === 0) {
        return NextResponse.json(
          { error: 'No verified domain yet: add a domain and publish its TXT record before scanning' },
          { status: 403 }
        );
      }
      for (const candidate of targets) {
        if (!targetIsCovered(sanitizeTarget(candidate), allowed)) {
          return NextResponse.json(
            { error: `${candidate} is not a verified domain for this organization` },
            { status: 403 }
          );
        }
      }
    }

    const primaryTarget = targets[0];
    const target = sanitizeTarget(primaryTarget);

    // The plan cap is checked before the hourly limiter: a request that cannot run must
    // not consume one of the account's hourly slots.
    const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const monthWhere = { orgId: user.orgId, createdAt: { gte: monthAgo } };
    const monthCount = await prisma.scan.count({ where: monthWhere });
    if (monthCount >= config.perMonth) {
      const oldest = await prisma.scan.findFirst({
        where: monthWhere,
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      });
      const freeAt = oldest ? oldest.createdAt.getTime() + 30 * 24 * 60 * 60 * 1000 : Date.now() + 3600 * 1000;
      const retryAfter = Math.max(60, Math.ceil((freeAt - Date.now()) / 1000));
      return NextResponse.json(
        { error: `Monthly limit reached (${config.perMonth} scans per 30 days on the ${plan} plan). Upgrade at /pricing` },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } }
      );
    }

    const hourRL = await rateLimitByUser(user.id, config.perHour, 3600, 'scan');
    if (!hourRL.success) {
      return NextResponse.json(
        { error: `Hourly limit (${config.perHour}/hour on the ${plan} plan). Try again in ${Math.max(1, Math.ceil((hourRL.reset * 1000 - Date.now()) / 60000))} min or upgrade at /pricing` },
        { status: 429, headers: { 'Retry-After': String(Math.max(60, hourRL.reset - Math.floor(Date.now() / 1000))) } }
      );
    }

    const scan = await prisma.scan.create({
      data: { target: rawTarget, scanType, status: 'running', orgId: user.orgId, createdById: user.id },
    });

    // Two concurrent requests can both pass the count above. Re-count after the insert and
    // roll back the row that went over the cap, so a plan limit is never exceeded.
    const afterInsert = await prisma.scan.count({ where: monthWhere });
    if (afterInsert > config.perMonth) {
      await prisma.scan.delete({ where: { id: scan.id } }).catch(() => {});
      return NextResponse.json(
        { error: `Monthly limit reached (${config.perMonth} scans per 30 days on the ${plan} plan). Upgrade at /pricing` },
        { status: 429 }
      );
    }

    startScanExecution({
      scanId: scan.id,
      target,
      scanType,
      orgId: user.orgId,
      portLimit: config.portLimit,
      targets,
    });

    return NextResponse.json({ scanId: scan.id, status: 'running', message: 'Scan started. This may take 5-30 minutes depending on target size.' });
  } catch (e: any) {
    console.error('[API]', e?.message || e);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest(req.headers);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const scans = await prisma.scan.findMany({
      where: { orgId: user.orgId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return NextResponse.json({ scans }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e: any) {
    console.error('[API]', e?.message || e);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
