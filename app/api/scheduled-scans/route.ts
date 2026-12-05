import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getUserFromRequest, isReadOnly } from '@/lib/auth';
import { configForPlan, effectivePlan, VALID_SCAN_TYPES } from '@/lib/plans';
import { isBlockedTarget, sanitizeTarget, hasSuspiciousInput } from '@/lib/middleware/security';
import { targetIsCovered } from '@/lib/domains';

export const dynamic = 'force-dynamic';

function parseCron(cron: string): Date {
  // Simple: daily, weekly, monthly presets
  const now = new Date();
  switch (cron) {
    case 'daily': return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    case 'weekly': return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    case 'monthly': return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    default: return new Date(now.getTime() + 24 * 60 * 60 * 1000);
  }
}

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest(req.headers);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const items = await prisma.scheduledScan.findMany({ where: { orgId: user.orgId }, orderBy: { createdAt: 'desc' } });
    return NextResponse.json({ scheduledScans: items });
  } catch (e: any) {
    console.error('[API]', e?.message || e);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest(req.headers);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (isReadOnly(user)) return NextResponse.json({ error: 'Read-only account' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    const { name, target, scanType, cron } = body;
    if (!name || !target || !scanType) return NextResponse.json({ error: 'Missing fields' }, { status: 400 });

    const type = String(scanType).toLowerCase();
    if (!VALID_SCAN_TYPES.includes(type) || type === 'bulk') {
      return NextResponse.json({ error: 'Invalid scan type for a scheduled scan' }, { status: 400 });
    }
    if (hasSuspiciousInput(String(target))) return NextResponse.json({ error: 'Suspicious input' }, { status: 400 });
    const cleanTarget = sanitizeTarget(String(target).trim());
    if (isBlockedTarget(cleanTarget)) return NextResponse.json({ error: 'Target blocked' }, { status: 403 });

    const org = await prisma.organization.findUnique({ where: { id: user.orgId } });

    if (org?.requireDomainVerification) {
      const verified = await prisma.domain.findMany({
        where: { orgId: user.orgId, verified: true },
        select: { domain: true },
      });
      const allowed = verified.map((d) => d.domain);
      if (allowed.length === 0 || !targetIsCovered(cleanTarget, allowed)) {
        return NextResponse.json(
          { error: `${cleanTarget} is not a verified domain for this organization` },
          { status: 403 }
        );
      }
    }

    // An expired paid period must not keep scheduled-scan limits.
    const plan = effectivePlan(org);
    const config = configForPlan(plan);
    if (!config.allowedTypes.includes(type)) {
      return NextResponse.json({ error: `${type} scan is not included in the ${plan} plan. Upgrade at /pricing` }, { status: 403 });
    }

    const item = await prisma.scheduledScan.create({
      data: { name, target: cleanTarget, scanType: type, cron: cron || 'daily', nextRun: parseCron(cron || 'daily'), orgId: user.orgId },
    });
    return NextResponse.json({ scheduledScan: item });
  } catch (e: any) {
    console.error('[API]', e?.message || e);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getUserFromRequest(req.headers);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (isReadOnly(user)) return NextResponse.json({ error: 'Read-only account' }, { status: 403 });
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
    await prisma.scheduledScan.deleteMany({ where: { id, orgId: user.orgId } });
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error('[API]', e?.message || e);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
