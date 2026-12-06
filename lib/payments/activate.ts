/**
 * Activating a paid plan, in one place.
 *
 * Every payment path (on-chain USDT verification, the Paddle notification endpoint and the
 * Stripe webhook kept as a fallback) ends with the same three effects: find or create the
 * buyer's account, move the organization's plan forward, and record the payment exactly once.
 * Keeping that in a single helper means the paths cannot drift apart — they previously would
 * have, since the USDT route owned the only copy.
 *
 * Idempotency is enforced by the unique constraint on Payment.txHash plus the duplicate check
 * below, because payment providers deliver the same event more than once.
 */
import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth';
import { nextPeriodEnd } from '@/lib/plans';

export type ActivationOutcome =
  | {
      status: 'activated';
      email: string;
      plan: string;
      orgId: string;
      /** True when this payment created the account, so the caller can send a set-password link. */
      created: boolean;
      tempPassword?: string;
      /** When the paid period ends. Logged by the caller so a plan's lifetime is explainable. */
      expiresAt: string;
    }
  | { status: 'duplicate'; email: string };

export async function activatePaidPlan(opts: {
  email: string;
  plan: string;
  amount: number;
  /**
   * Unique payment reference, which is also the idempotency key: `paddle:<transaction id>`,
   * `stripe:<session id>`, or an on-chain transaction hash. A second delivery of the same
   * event must not grant a second period, and this string is what stops it.
   */
  reference: string;
  stripeCustomerId?: string | null;
}): Promise<ActivationOutcome> {
  const email = opts.email.toLowerCase().trim();
  const customerId = opts.stripeCustomerId || null;

  // Fast path: the same payment has already been applied.
  const existingPayment = await prisma.payment.findUnique({ where: { txHash: opts.reference } });
  if (existingPayment) return { status: 'duplicate', email };

  // Hashing outside the transaction: bcrypt is deliberately slow, and holding a database
  // transaction open for ~100ms of CPU work per payment wastes a pooled connection.
  const tempPassword = crypto.randomBytes(9).toString('base64url');
  const passwordHash = await hashPassword(tempPassword);

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      let created = false;
      let orgId: string;
      let expiresAt: Date;

      const existingUser = await tx.user.findUnique({
        where: { email },
        select: { id: true, orgId: true },
      });

      if (!existingUser) {
        expiresAt = nextPeriodEnd(null);
        const org = await tx.organization.create({
          data: {
            name: email.split('@')[0] || 'workspace',
            plan: opts.plan,
            planStartedAt: new Date(),
            planExpiresAt: expiresAt,
            ...(customerId ? { stripeCustomerId: customerId } : {}),
          },
          select: { id: true },
        });
        await tx.user.create({
          data: { email, passwordHash, verified: true, orgId: org.id },
        });
        created = true;
        orgId = org.id;
      } else {
        orgId = existingUser.orgId;
        const current = await tx.organization.findUnique({
          where: { id: orgId },
          select: { plan: true, planExpiresAt: true },
        });
        // Paying for the same plan again extends the current period; switching plans starts
        // a fresh one. Without this, a renewal would shorten the time the customer paid for.
        const renewal = current?.plan === opts.plan && !!current?.planExpiresAt;
        expiresAt = nextPeriodEnd(renewal ? current!.planExpiresAt : null);
        await tx.organization.update({
          where: { id: orgId },
          data: {
            plan: opts.plan,
            planExpiresAt: expiresAt,
            ...(renewal ? {} : { planStartedAt: new Date() }),
            ...(customerId ? { stripeCustomerId: customerId } : {}),
          },
        });
      }

      await tx.payment.create({
        data: { txHash: opts.reference, email, plan: opts.plan, amount: opts.amount },
      });

      return { created, orgId, expiresAt: expiresAt!.toISOString() };
    });

    return {
      status: 'activated',
      email,
      plan: opts.plan,
      orgId: outcome.orgId,
      expiresAt: outcome.expiresAt,
      created: outcome.created,
      ...(outcome.created ? { tempPassword } : {}),
    };
  } catch (e: any) {
    // Two deliveries of the same event can pass the pre-check at the same moment; the unique
    // index on txHash is the real arbiter, and losing that race means the work is already done.
    if (e?.code === 'P2002') return { status: 'duplicate', email };
    throw e;
  }
}
