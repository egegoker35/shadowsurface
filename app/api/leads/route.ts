import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { rateLimitByIP } from '@/lib/middleware/rateLimit';
import { clientIp } from '@/lib/middleware/security';
import { sendLeadNotification } from '@/lib/email';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const PLANS = ['free', 'starter', 'professional', 'enterprise'] as const;

/**
 * The pricing page collects a company name, but the Lead table has no company column and
 * deploys do not run migrations. Folding the name into the stored message keeps what the
 * customer typed instead of silently dropping it before the admin ever sees the request.
 */
const schema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  company: z.string().trim().max(160).optional().or(z.literal('')),
  plan: z.enum(PLANS),
  message: z.string().trim().max(2000).optional().or(z.literal('')),
});

export async function POST(req: NextRequest) {
  try {
    const ip = clientIp(req.headers);
    const rl = await rateLimitByIP(ip, 5, 3600, 'lead');
    if (!rl.success) {
      return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
    }

    // A public form stored whatever it was sent: any string as an email, unbounded message
    // bodies, and an echoed database row in the response.
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Name, a valid email and a plan are required' }, { status: 400 });
    }

    const { name, email, company, plan, message } = parsed.data;
    const note = [company ? `Company: ${company}` : '', message || ''].filter(Boolean).join('\n');

    await prisma.lead.create({
      data: { name, email: email.toLowerCase(), plan, message: note || null },
    });

    // Fire the notification after the row is stored: the lead is safe even if mail fails, and
    // a mail outage must not turn a valid submission into an error for the visitor.
    void sendLeadNotification({ name, email, company, plan, message })
      .catch((e) => console.error('[Leads] notification failed:', e?.message || e));

    // The created row is not echoed back: a public form has no reason to learn database ids.
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error('[Leads API Error]', e?.message || e);
    return NextResponse.json({ error: 'Failed to save' }, { status: 500 });
  }
}
