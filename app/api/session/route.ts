import { NextRequest, NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import { configForPlan, effectivePlan } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Cheap identity probe for the navbar.
 *
 * The header used to decode the stored JWT locally, so it kept showing "egegoker35 · ACCOUNT"
 * for a token the server had already stopped accepting. This endpoint answers the only
 * question that matters - is this session still valid - and returns the plan the account is
 * actually entitled to right now.
 */
export async function GET(req: NextRequest) {
  const user = await getUserFromRequest(req.headers);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const plan = effectivePlan(user.org);
  const limits = configForPlan(plan);
  const { passwordHash: _ph, ...safeUser } = user as any;

  return NextResponse.json(
    {
      user: { id: safeUser.id, email: safeUser.email, role: safeUser.role, verified: safeUser.verified },
      plan,
      perMonth: limits.perMonth,
      organization: user.org
        ? { id: user.org.id, name: user.org.name, plan: user.org.plan, planExpiresAt: user.org.planExpiresAt }
        : null,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
