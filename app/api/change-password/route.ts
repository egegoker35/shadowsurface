import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getUserFromRequest, hashPassword, verifyPassword } from '@/lib/auth';
import { rateLimitByUser } from '@/lib/middleware/rateLimit';
import { z } from 'zod';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const schema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z
    .string()
    .min(8, 'Use at least 8 characters')
    .max(200)
    .regex(/[A-Za-z]/, 'Include at least one letter')
    .regex(/\d/, 'Include at least one number'),
});

/**
 * Lets an account replace its own password.
 *
 * The admin console hands out one-time passwords ("Issue temporary password"), and the
 * console text promises the previous password stops working - but there was no way for the
 * customer to choose a new one, so every temp password stayed valid forever and the only
 * way to change it was another admin reset.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest(req.headers);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // A stolen session must not become a free brute-force oracle on the current password.
    const rl = await rateLimitByUser(user.id, 5, 900, 'change-password');
    if (!rl.success) {
      return NextResponse.json(
        { error: 'Too many password change attempts. Try again in 15 minutes.' },
        { status: 429, headers: { 'Retry-After': String(Math.max(60, rl.reset - Math.floor(Date.now() / 1000))) } }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid password' },
        { status: 400 }
      );
    }

    const ok = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
    if (!ok) return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 });

    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return NextResponse.json({ error: 'Choose a password you have not used here before' }, { status: 400 });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(parsed.data.newPassword) },
    });

    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error('[Change Password]', e);
    return NextResponse.json({ error: 'Could not change the password' }, { status: 500 });
  }
}
