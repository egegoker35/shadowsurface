import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getUserFromRequest } from '@/lib/auth';
import { configForPlan, effectivePlan } from '@/lib/plans';

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest(req.headers);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [scanCount, scansThisMonth, assetCount, cloudCount, highRiskAssets, scans, org] = await Promise.all([
      prisma.scan.count({ where: { orgId: user.orgId } }),
      prisma.scan.count({ where: { orgId: user.orgId, createdAt: { gte: monthAgo } } }),
      prisma.asset.count({ where: { scan: { orgId: user.orgId } } }),
      prisma.cloudAsset.count({ where: { scan: { orgId: user.orgId } } }),
      prisma.asset.findMany({
        where: { scan: { orgId: user.orgId }, riskScore: { gte: 70 } },
        orderBy: { riskScore: 'desc' },
        take: 5,
        include: { scan: true },
      }),
      prisma.scan.findMany({ where: { orgId: user.orgId }, orderBy: { createdAt: 'desc' }, take: 10 }),
      prisma.organization.findUnique({ where: { id: user.orgId } }),
    ]);

    const { passwordHash: _ph, ...safeUser } = user;
    const plan = effectivePlan(org);
    const limits = configForPlan(plan);
    return NextResponse.json({
      scanCount,
      scansThisMonth,
      plan,
      limits,
      planExpiresAt: org?.planExpiresAt || null,
      assetCount,
      cloudCount,
      highRiskAssets,
      scans,
      user: safeUser,
      organization: org,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e: any) {
    console.error('[API]', e?.message || e);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
