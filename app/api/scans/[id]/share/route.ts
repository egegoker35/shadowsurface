import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getUserFromRequest, isReadOnly } from '@/lib/auth';
import { newShareToken, shareExpiry, shareUrl, SHARE_TTL_DAYS } from '@/lib/share';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Creates (or returns) a public link for one scan.
 *
 * A read-only account cannot create one: the link exposes a scan to anyone who has it, which is
 * a write-equivalent action on the organization's data. Sharing is deliberately re-usable —
 * calling this twice returns the same live link instead of piling up tokens nobody tracks.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await getUserFromRequest(req.headers);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (isReadOnly(user)) {
      return NextResponse.json({ error: 'Read-only accounts cannot create share links' }, { status: 403 });
    }

    const scan = await prisma.scan.findFirst({ where: { id, orgId: user.orgId }, select: { id: true } });
    if (!scan) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const existing = await prisma.shareLink.findFirst({
      where: { scanId: id, orgId: user.orgId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });

    if (existing) {
      return NextResponse.json({
        url: shareUrl(existing.token),
        token: existing.token,
        expiresAt: existing.expiresAt,
        views: existing.views,
        reused: true,
      });
    }

    const link = await prisma.shareLink.create({
      data: { token: newShareToken(), scanId: id, orgId: user.orgId, expiresAt: shareExpiry() },
    });

    return NextResponse.json({
      url: shareUrl(link.token),
      token: link.token,
      expiresAt: link.expiresAt,
      views: 0,
      reused: false,
      ttlDays: SHARE_TTL_DAYS,
    });
  } catch (e: any) {
    console.error('[Share]', e?.message || e);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

/** Revokes every live link for this scan. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await getUserFromRequest(req.headers);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (isReadOnly(user)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const scan = await prisma.scan.findFirst({ where: { id, orgId: user.orgId }, select: { id: true } });
    if (!scan) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const result = await prisma.shareLink.updateMany({
      where: { scanId: id, orgId: user.orgId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return NextResponse.json({ revoked: result.count });
  } catch (e: any) {
    console.error('[Share]', e?.message || e);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
