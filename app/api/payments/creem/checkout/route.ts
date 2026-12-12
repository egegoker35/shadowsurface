import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { appBaseUrl } from '@/lib/payments/stripe';
import { isPaidPlan } from '@/lib/payments/catalog';
import { creemCheckoutReady, createCreemCheckout, productIdForPlan } from '@/lib/payments/creem';
import { clientIp } from '@/lib/middleware/ip';
import { rateLimitByIP } from '@/lib/middleware/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Creates a Creem checkout session and returns the URL for the browser to navigate to.
 *
 * The browser sends only a plan id and an email. The price lives on the Creem product, and the
 * webhook re-checks the charged amount against the catalog before any plan is granted — so a
 * request that names $1,999 while paying $99 activates nothing.
 *
 * No session is required: a first-time buyer pays before they have an account, and the webhook
 * creates the account from the email the provider returns. That is the same order the USDT flow
 * already uses, and it keeps registration out of the path to payment.
 */
export async function POST(req: NextRequest) {
  if (!creemCheckoutReady) {
    // 409, not 503: App Platform swaps any 5xx from the app for its own error page, so a 503 here
    // would reach the buyer as "Well, This is unexpected" instead of this sentence. 409 is the
    // status the Stripe branch already uses for "this plan cannot be bought by card yet".
    return NextResponse.json(
      { error: 'Card checkout is not available right now.' },
      { status: 409 }
    );
  }

  // One bucket per address: creating a session is a server-to-server call, and a page that opens
  // it repeatedly should not be able to spend the account's rate limit at the provider.
  const limit = await rateLimitByIP(clientIp(req.headers), 10, 300, 'creem-checkout');
  if (!limit.success) {
    return NextResponse.json(
      { error: 'Too many checkout attempts. Please wait a few minutes.' },
      { status: 429 }
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const plan = String(body?.plan || '').trim();
  if (!isPaidPlan(plan) || !productIdForPlan(plan)) {
    return NextResponse.json({ error: 'That plan cannot be bought by card.' }, { status: 400 });
  }

  const email = String(body?.email || '').trim().toLowerCase();
  // The email is optional here (Creem collects it at checkout) but when it is sent it must be
  // usable — a malformed address would prefill the form with something the buyer has to correct.
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: 'That email address is not valid.' }, { status: 400 });
  }

  const result = await createCreemCheckout({
    plan,
    email,
    // The webhook is what grants access; this redirect only carries the buyer back to a page that
    // knows how to say "payment received, your plan is activating".
    successUrl: `${appBaseUrl()}/pricing?paid=1`,
    // Sent to Creem so a support question can be tied to the click that created the session.
    requestId: crypto.randomBytes(12).toString('hex'),
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: 'Could not open the card checkout. Please try again.' },
      { status: 502 }
    );
  }

  console.info('[Billing] creem checkout created', JSON.stringify({ plan, session: result.id }));
  return NextResponse.json({ url: result.url }, { headers: { 'Cache-Control': 'no-store' } });
}
