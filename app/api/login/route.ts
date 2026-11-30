import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { verifyPassword, createToken } from '@/lib/auth';
import { rateLimitByIP, peekRateLimit, recordRateLimitHit } from '@/lib/middleware/rateLimit';
import { z } from 'zod';
import { clientIp } from '@/lib/middleware/security';

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });

export async function POST(req: NextRequest) {
  try {
    const ip = clientIp(req.headers);
    // Per-IP is the outer net: shared office addresses must not be locked out by one
    // person's typos, so the window is wider than a single account's.
    const rl = await rateLimitByIP(ip, 20, 900, 'login');
    if (!rl.success) {
      return NextResponse.json(
        { error: 'Too many login attempts from this network. Try again in 15 minutes.' },
        { status: 429, headers: { 'Retry-After': String(Math.max(60, rl.reset - Math.floor(Date.now() / 1000))) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
    const { email: rawEmail, password } = parsed.data;
    const email = rawEmail.toLowerCase().trim();

    // Per-account lockout: rotating IPs used to give an attacker unlimited guesses against
    // one mailbox. Only failed attempts are recorded, so a normal sign-in never counts.
    const ACCOUNT_MAX = 10;
    const ACCOUNT_WINDOW = 900;
    const accountKey = `login-account:${email}`;
    const account = await peekRateLimit(accountKey, ACCOUNT_MAX, ACCOUNT_WINDOW);
    if (!account.success) {
      return NextResponse.json(
        { error: 'Too many failed sign-in attempts for this account. Try again in 15 minutes.' },
        { status: 429, headers: { 'Retry-After': String(Math.max(60, account.reset - Math.floor(Date.now() / 1000))) } }
      );
    }

    const user = await prisma.user.findUnique({ where: { email }, include: { org: true } });
    if (!user) {
      await recordRateLimitHit(accountKey, ACCOUNT_WINDOW);
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      await recordRateLimitHit(accountKey, ACCOUNT_WINDOW);
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }
    const token = await createToken({ userId: user.id, email: user.email, orgId: user.orgId });
    return NextResponse.json({ token, user: { id: user.id, email: user.email, verified: user.verified }, organization: user.org });
  } catch (e: any) {
    console.error('[Login Error]', e?.message || e);
    return NextResponse.json({ error: 'Sign-in failed. Please try again.' }, { status: 500 });
  }
}
