'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import { USDT_TRC20_ADDRESS, USDT_ADDRESS_FORMAT_OK } from '@/lib/usdtAddress';
import MarketingFooter from '@/components/landing/MarketingFooter';

// `unit` and `note` replace the old `/month` suffix. A paid plan here is one 30-day period charged
// once, and the refund policy says so in as many words — a price label reading "/month" promises a
// recurring subscription that does not exist, which is both a support ticket and a refund claim.
const plans = [
  {
    name: 'Free',
    price: '$0',
    unit: '',
    note: 'No card needed',
    planId: 'free',
    description: 'Explore before you commit.',
    features: [
      '1 user',
      'Dashboard access',
      '1 scan/hour, 2 scans/month',
      'Subdomain scan',
      'Port Scan (top 10 ports)',
      'View scan history',
      'Export reports (read-only)',
    ],
    unavailable: ['CVE Check', 'Cloud Scan', 'Full Scan', 'Bulk Scan', 'API access', 'Team invites'],
    cta: 'Sign Up Free',
    ctaStyle: 'outline',
  },
  {
    name: 'Starter',
    price: '$99',
    unit: 'USD',
    note: 'One-time · 30 days',
    planId: 'starter',
    description: 'For small teams getting started.',
    features: [
      '1 user',
      '5 scans/hour, 20/month',
      'Subdomain Only scan',
      'Port Scan (top 20 ports)',
      'CVE Check (known vulnerabilities)',
      'Per-asset risk scoring',
    ],
    unavailable: ['Cloud Scan (S3/GCS/Azure)', 'Full combined scan', 'Bulk multi-domain scan', 'Team invites', 'API access'],
    cta: 'Get Started',
    ctaStyle: 'solid',
  },
  {
    name: 'Professional',
    price: '$499',
    unit: 'USD',
    note: 'One-time · 30 days',
    planId: 'professional',
    description: 'For security teams that need deeper intel.',
    features: [
      '5 users',
      '20 scans/hour, 200/month',
      'Subdomain Only scan',
      'Port Scan (top 50 ports)',
      'Full CVE mapping',
      'Cloud Scan (S3/GCS/Azure)',
      'Full Scan (everything combined)',
      'Report export (print / PDF)',
      'Priority support',
    ],
    unavailable: ['Bulk Scan (multi-domain)', 'API access'],
  },
];

/**
 * Two product families, not four buttons on one row.
 *
 * Self-serve is a machine: pay, scan, read the report. Managed is the same machine with a person
 * attached — somebody reads every finding, writes the report and re-scans after the fix. They used
 * to sit in a single row as a "$1,999 Enterprise" card, which made the most expensive line read
 * like nothing more than a bigger quota. Keeping the `enterprise` plan id means the entitlement
 * (bulk domains, API, unlimited seats) and every existing activation still resolve unchanged.
 */
const managedPlan = {
  name: 'Managed',
  price: '$1,999',
  unit: 'USD',
  note: 'Invoiced · 30 days',
  planId: 'enterprise',
  description: 'A full scan, a written report a non-engineer can act on, and a re-scan that proves the fix.',
  features: [
    'Everything in Professional, for 1 to 50 domains per scan',
    'Every finding triaged by a human before it reaches you',
    'Plain-language written report, one page per finding',
    'Priority order: what to fix first, and what can wait',
    'Re-scan after your fix, each finding closed with fresh evidence',
    'Unlimited users, top-100 ports, full REST API',
    'Direct email line to the person who ran the scan',
  ],
  unavailable: [
    'Exploitation or penetration testing',
    'Fixes performed by us',
    '24/7 monitoring or on-call',
    'Internal networks and authenticated application logic',
  ],
};

const MANAGED_MAILTO = `mailto:destek@shadowsurface.app?subject=${encodeURIComponent(
  'Managed plan enquiry (30 days)'
)}&body=${encodeURIComponent('Domains in scope:\n\nWhat we need to prove:\n\nWho reads the report:\n')}`;

/**
 * The retainer is the only recurring line on the site, and it exists because the managed work is
 * naturally periodic: the reasons to scan again do not stop after thirty days. It is invoiced
 * monthly rather than charged to a stored card, which keeps it out of the subscription machinery
 * entirely — no processor renewal, no dunning, no card on file.
 *
 * Priced below the one-month price on purpose: a customer who commits to every month should pay
 * less per month than one who buys thirty days at a time.
 */
const retainerPlan = {
  name: 'Managed retainer',
  price: '$1,499',
  unit: 'USD / month',
  note: 'Invoiced monthly · rolling',
  description:
    'The managed engagement above, repeated every month: re-scan, re-triage, and a written note on what changed since the last one.',
  features: [
    'Everything in the one-month engagement, every month',
    'Automated re-scan on a schedule you choose, weekly by default',
    'Change tracking between runs: new hosts, new open ports, changed versions',
    'A confirmed critical finding is raised with you the same day, not at month end',
    'One written update a month: what changed, what closed, what is still open',
    'Unlimited re-scans after your fixes — verification is part of the retainer',
    'Direct email line to the person who ran the scan',
  ],
  unavailable: [
    'Exploitation or penetration testing',
    'Fixes performed by us',
    '24/7 monitoring or on-call',
    'Internal networks and authenticated application logic',
  ],
};

const RETAINER_MAILTO = `mailto:destek@shadowsurface.app?subject=${encodeURIComponent(
  'Managed retainer enquiry (monthly)'
)}&body=${encodeURIComponent(
  'Domains in scope:\n\nHow often should we re-scan:\n\nWho reads the report:\n\nInvoicing details (company, tax number, address):\n'
)}`;

// One accent, not four. The previous scheme gave each tier its own button colour — green, blue,
// grey, amber — which reads as four competing primary actions. Amber was worse than busy: it is the
// warning colour, so the most expensive plan looked like a caution. Here green belongs to the plan
// being recommended, paid tiers are neutral outlines, and Free is deliberately the quietest so the
// eye lands on the decision that matters.
const PLAN_ACCENT: Record<
  string,
  { bar: string; name: string; check: string; card: string; cta: string; recommended: boolean }
> = {
  free: {
    bar: 'bg-line',
    name: 'text-subtle',
    check: 'text-subtle/80',
    card: 'border-line hover:border-lineStrong',
    // Not muted. A free signup is the lowest-friction action on this page; a greyed button reads as
    // "unavailable", which is the opposite of what it does.
    cta: 'border border-lineStrong text-heading hover:border-brand/50 hover:text-brandLight',
    recommended: false,
  },
  starter: {
    bar: 'bg-lineStrong',
    name: 'text-heading',
    check: 'text-brandLight',
    card: 'border-line hover:border-lineStrong',
    cta: 'border border-lineStrong text-heading hover:border-brand/50 hover:text-brandLight',
    recommended: false,
  },
  professional: {
    bar: 'bg-brand',
    name: 'text-brandLight',
    check: 'text-brandLight',
    card: 'border-brand/50 ring-1 ring-brand/15 hover:border-brand/70',
    // The transparent border is not decoration: every other CTA carries a 1px border, and without
    // one this button renders 2px shorter, so the row of buttons no longer shares a baseline.
    cta: 'border border-transparent bg-brand text-[#04140C] hover:bg-[#3EE0A6]',
    recommended: true,
  },
  enterprise: {
    bar: 'bg-lineStrong',
    name: 'text-heading',
    check: 'text-brandLight',
    card: 'border-line hover:border-lineStrong',
    cta: 'border border-lineStrong text-heading hover:border-brand/50 hover:text-brandLight',
    recommended: false,
  },
};

function Tick({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      className={`mt-[3px] h-3 w-3 shrink-0 ${className}`}
    >
      <path d="M2 6.4 4.7 9 10 3.2" />
    </svg>
  );
}

function Cross({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className={`mt-[3px] h-2.5 w-2.5 shrink-0 ${className}`}
    >
      <path d="M3 3l6 6M9 3l-6 6" />
    </svg>
  );
}

export default function PricingPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<any>(null);
  const [step, setStep] = useState<'form' | 'payment' | 'verify' | 'success'>('form');
  const [form, setForm] = useState({ name: '', email: '', company: '' });
  const [txHash, setTxHash] = useState('');
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [tempPassword, setTempPassword] = useState('');
  // Card checkout is enabled by the server, not by a build-time flag, so adding the Stripe
  // key later turns it on without a rebuild.
  const [stripe, setStripe] = useState<{ enabled: boolean } | null>(null);
  // Paddle is the primary card provider (it can onboard a business registered in Türkiye, which
  // Stripe cannot). Its checkout is an overlay, not a redirect, so the browser also needs the
  // public client token and the price ids created in the Paddle dashboard.
  const [paddle, setPaddle] = useState<{
    enabled: boolean;
    clientToken: string;
    sandbox: boolean;
    prices: Array<{ plan: string; priceId: string | null; amount: number; name: string }>;
  } | null>(null);
  // Creem is the card provider that is actually approved. Unlike Paddle's overlay it hands back a
  // hosted URL and the browser navigates away, so no client SDK and no public token are needed.
  const [creem, setCreem] = useState<{ enabled: boolean } | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'paid' | 'canceled'; text: string } | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  useEffect(() => {
    let alive = true;
    fetch('/api/payments/stripe/config')
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((d) => alive && setStripe({ enabled: !!d.enabled }))
      .catch(() => alive && setStripe({ enabled: false }));
    fetch('/api/payments/paddle/config')
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((d) =>
        alive &&
        setPaddle({
          enabled: !!d.enabled,
          clientToken: String(d.clientToken || ''),
          sandbox: !!d.sandbox,
          prices: Array.isArray(d.prices) ? d.prices : [],
        })
      )
      .catch(
        () => alive && setPaddle({ enabled: false, clientToken: '', sandbox: false, prices: [] })
      );
    fetch('/api/payments/creem/config')
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((d) => alive && setCreem({ enabled: !!d.enabled }))
      .catch(() => alive && setCreem({ enabled: false }));
    return () => {
      alive = false;
    };
  }, []);

  // Stripe sends the buyer back here, or to the dashboard when they were signed in.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('paid') === '1') {
      setNotice({
        kind: 'paid',
        text:
          'Payment received. Your plan activates within a few seconds — refresh the dashboard if it still shows the old plan. If this is a new account, check your email for a link to set your password.',
      });
    } else if (params.get('canceled') === '1') {
      setNotice({ kind: 'canceled', text: 'Checkout cancelled. No payment was taken.' });
    }
  }, []);

  const openModal = (plan: any) => {
    setSelectedPlan(plan);
    setModalOpen(true);
    setStep('form');
    setForm({ name: '', email: '', company: '' });
    setVerifyError('');
  };

  const submitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormSubmitting(true);
    setVerifyError('');
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, plan: selectedPlan?.planId }),
      });
      setFormSubmitting(false);
      if (res.ok) {
        setStep('payment');
      } else {
        const data = await res.json().catch(() => ({}));
        setVerifyError(data.error || 'Failed to submit. Please try again.');
      }
    } catch {
      setFormSubmitting(false);
      setVerifyError('Network error. Please try again.');
    }
  };

  const verifyPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyLoading(true);
    setVerifyError('');
    const res = await fetch('/api/payments/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ txHash, email: form.email, plan: selectedPlan?.planId }),
    });
    const data = await res.json();
    setVerifyLoading(false);
    if (res.ok) {
      setTempPassword(data.tempPassword || '');
      setStep('success');
    } else {
      setVerifyError(data.error || 'Verification failed');
    }
  };

  /**
   * Opens Paddle's checkout overlay. Returns true when Paddle handled the click.
   *
   * Paddle.js is loaded on demand: most visitors to this page only read the prices, and putting a
   * third-party script in the critical path for them buys nothing.
   */
  const openPaddleCheckout = async (planId: string): Promise<boolean> => {
    if (!paddle?.enabled) return false;

    const price = paddle.prices.find((p) => p.plan === planId);
    if (!price?.priceId) {
      setVerifyError('This plan is not available for card payment yet.');
      return true;
    }

    if (!(window as any).Paddle) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Paddle.js failed to load'));
        document.head.appendChild(script);
      });
    }

    const Paddle = (window as any).Paddle;

    // Sandbox is selected with Environment.set(), NOT with an option on Initialize — passing
    // `environment` there throws "Unknown option parameter 'environment'". The throw matters more
    // than it looks: Initialize never runs, the SDK keeps its production default, and the checkout
    // then calls the live API with a test token and is rejected with a 403.
    //
    // The order is fixed: Environment.set() first, Initialize() second.
    if (paddle.sandbox) {
      Paddle.Environment?.set?.('sandbox');
    }

    // Initialize installs global handlers; calling it once per click stacks them up. A module-level
    // flag keeps it to one call per page load without needing state that survives navigation.
    const w = window as any;
    if (!w.__paddleReady) {
      Paddle.Initialize({ token: paddle.clientToken });
      w.__paddleReady = true;
    }

    Paddle.Checkout.open({
      items: [{ priceId: price.priceId, quantity: 1 }],
      ...(form.email ? { customer: { email: form.email } } : {}),
      // The webhook reads the plan back from the price id, not from here; customData is what lets
      // the confirmation email reach the buyer who typed an address the account does not have yet.
      customData: { plan: planId, email: form.email },
      settings: { successUrl: `${window.location.origin}/pricing?paid=1` },
    });
    return true;
  };

  const startCardCheckout = async () => {
    if (!selectedPlan) return;
    setCheckoutLoading(true);
    setVerifyError('');
    try {
      // Creem first: it is the provider whose account is approved, so its URL is the one that will
      // actually open. The other branches stay as fallbacks for a second provider going live.
      if (creem?.enabled) {
        const res = await fetch('/api/payments/creem/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan: selectedPlan.planId, email: form.email }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.url) {
          // Hosted checkout: the card form is served by the provider, never by this app.
          window.location.href = data.url;
          return;
        }
        setVerifyError(data.error || 'Card checkout is unavailable right now.');
        setCheckoutLoading(false);
        return;
      }

      if (paddle?.enabled) {
        try {
          const handled = await openPaddleCheckout(selectedPlan.planId);
          if (handled) {
            // The overlay stays open over this page, so there is no navigation to wait for.
            setCheckoutLoading(false);
            return;
          }
        } catch {
          setVerifyError('Could not open the card checkout. Please try again.');
          setCheckoutLoading(false);
          return;
        }
      }

      const token = localStorage.getItem('ss_token');
      const res = await fetch('/api/payments/stripe/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ plan: selectedPlan.planId, email: form.email }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        // Hosted Checkout: the card form is served by Stripe, never by this app.
        window.location.href = data.url;
        return;
      }
      setVerifyError(data.error || 'Card checkout is unavailable right now.');
    } catch {
      setVerifyError('Network error. Please try again.');
    }
    setCheckoutLoading(false);
  };

  const copyText = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  // Null while the config request is in flight, so nothing claims checkout is closed before we know.
  const cardReady = creem?.enabled === true || paddle?.enabled === true || stripe?.enabled === true;
  // Whose checkout the button opens — the copy names the provider, and these are not
  // interchangeable to a buyer reading their statement.
  const cardProvider = creem?.enabled ? 'Creem' : paddle?.enabled ? 'Paddle' : 'Stripe';
  const checkoutClosed = stripe !== null && !cardReady && !USDT_ADDRESS_FORMAT_OK;

  return (
    <div className="min-h-screen bg-canvas text-body">
      <Navbar />
      <section className="pt-32 pb-20 px-4">
        <div className="max-w-6xl mx-auto text-center">
          <div className="mb-5 flex items-center justify-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-subtle">
            <span aria-hidden className="h-1.5 w-1.5 bg-brand" />
            <span>Plans and limits</span>
          </div>
          <h1 className="mb-4 text-[2.5rem]  leading-[1.08] tracking-[-0.02em]  sm:text-[3.1rem] font-semibold">
            Simple, transparent pricing
          </h1>
          {notice && (
            <div
              role="status"
              className={`mx-auto mb-8 flex max-w-2xl items-start gap-2.5 border px-4 py-3 text-left ${
                notice.kind === 'paid' ? 'border-brand/25 bg-brandSoft' : 'border-line bg-panel'
              }`}
            >
              <span
                aria-hidden
                className={`mt-1.5 h-1.5 w-1.5 shrink-0 ${notice.kind === 'paid' ? 'bg-brand' : 'bg-subtle'}`}
              />
              <p
                className={`text-[12.5px] leading-relaxed ${
                  notice.kind === 'paid' ? 'text-brandLight' : 'text-muted'
                }`}
              >
                {notice.text}
              </p>
            </div>
          )}

          {cardReady || USDT_ADDRESS_FORMAT_OK ? (
            <p className="mx-auto mb-12 max-w-2xl text-lg text-muted">
              {/* A plan is one 30-day period, charged once — there is nothing to cancel, and
                  saying otherwise invites a support request and a refund claim. */}
              {cardReady && USDT_ADDRESS_FORMAT_OK
                ? 'Pay by card or crypto. No hidden fees, no auto-renewal.'
                : cardReady
                  ? 'Pay securely by card. No hidden fees, no auto-renewal.'
                  : 'Pay with crypto. No hidden fees, no auto-renewal.'}
            </p>
          ) : checkoutClosed ? (
            <div className="mx-auto mb-10 flex max-w-xl items-start gap-2.5 border border-warn/25 bg-warnSoft px-4 py-3 text-left">
              <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-warn" />
              <p className="text-[12.5px] leading-relaxed text-warn">
                Online checkout is temporarily unavailable. Email{' '}
                <a href="mailto:destek@shadowsurface.app" className="underline underline-offset-2">
                  destek@shadowsurface.app
                </a>{' '}
                and the plan is activated manually.
              </p>
            </div>
          ) : (
            <div className="mb-12" />
          )}

          {/* The two families are labelled before the cards start, so the reader knows what row one is
              buying before comparing prices inside it. */}
          <div className="mx-auto max-w-7xl">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
              <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-heading">
                Self-serve — buy online, scan starts immediately
              </h2>
              <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">
                Automatic scan · automatic report · no human in the loop
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 max-w-7xl mx-auto">
            {plans.map((plan) => {
              const acc = PLAN_ACCENT[plan.planId];
              return (
              <div key={plan.name} className={`relative flex h-full flex-col overflow-hidden rounded-[3px] border bg-panel p-5 pt-6 text-left transition-colors ${acc.card}`}>
                <span aria-hidden className={`absolute inset-x-0 top-0 h-[2px] ${acc.bar}`} />
                {acc.recommended && (
                  <span className="absolute right-3 top-3 border border-brand/40 bg-brandSoft px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-brandLight">
                    Recommended
                  </span>
                )}
                <h3 className={`mb-3 font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] ${acc.name}`}>
                  {plan.name}
                </h3>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[2.1rem] font-semibold leading-none tracking-[-0.03em] text-heading">
                    {plan.price}
                  </span>
                  {plan.unit && <span className="text-[11px] text-subtle">{plan.unit}</span>}
                </div>
                <p className="mt-2 font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">{plan.note}</p>
                {/* Two lines of room even when the copy is shorter: otherwise the feature lists start at a
                    different height in each card, and a row that does not line up across columns reads as
                    sloppy on a page whose whole job is side-by-side comparison. */}
                <p className="mb-4 mt-3 text-[12.5px] leading-relaxed text-muted sm:min-h-[41px]">
                  {plan.description}
                </p>
                <ul className="space-y-1.5 text-xs text-body">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2"><Tick className={acc.check} /><span>{f}</span></li>
                  ))}
                </ul>
                {/* The spacer sits above the excluded list, not below it, so the excluded rows and the
                    buttons share one baseline across the four cards. Anchoring them to the top instead
                    leaves the dividers stepping down the row. */}
                <div className="flex-1" />
                {plan.unavailable.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-line pt-3 text-xs text-subtle">
                    {plan.unavailable.map((f) => (
                      <li key={f} className="flex items-start gap-2"><Cross className="text-subtle/70" /><span>{f}</span></li>
                    ))}
                  </ul>
                )}
                <div className="pt-4">
                  {plan.planId === 'free' ? (
                    <a href="/register" className={`block w-full rounded-[3px] py-2 text-center text-sm font-semibold transition-colors ${acc.cta}`}>Sign Up Free</a>
                  ) : (
                    <button onClick={() => openModal(plan)} className={`block w-full rounded-[3px] py-2 text-center text-sm font-semibold transition-colors ${acc.cta}`}>
                      Get Started
                    </button>
                  )}
                </div>
              </div>
              );
            })}
          </div>

          {/* States the one thing a "$499/month" label left ambiguous: what happens on day 31. */}
          <p className="mx-auto mt-10 max-w-2xl text-[12.5px] leading-relaxed text-muted">
            After the 30 days end, the account returns to the Free plan. Nothing renews automatically and no card is
            stored. A first purchase can be refunded within 14 days — see the{' '}
            <Link href="/refund" className="text-brandLight underline underline-offset-2">
              refund policy
            </Link>
            .
          </p>

          {/* ─── MANAGED ─────────────────────────────────────────────────────────────── */}
          <div className="mx-auto mt-14 max-w-7xl">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
              <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-heading">
                Managed — a person reads every finding
              </h2>
              <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">
                Invoiced · onboarding before the first scan
              </p>
            </div>

            <div className="mt-6 grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
              <div className="relative flex flex-col overflow-hidden rounded-[3px] border border-lineStrong bg-panel p-6">
                <span aria-hidden className="absolute inset-x-0 top-0 h-[2px] bg-heading/50" />
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-heading">
                    {managedPlan.name}
                  </h3>
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">
                    30 days
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-[2.1rem] font-semibold leading-none tracking-[-0.03em] text-heading">
                    {managedPlan.price}
                  </span>
                  <span className="text-[11px] text-subtle">{managedPlan.unit}</span>
                </div>
                <p className="mt-2 font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">
                  {managedPlan.note}
                </p>
                <p className="mb-4 mt-3 text-[12.5px] leading-relaxed text-muted">{managedPlan.description}</p>
                <ul className="space-y-1.5 text-xs text-body">
                  {managedPlan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Tick className="text-brandLight" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex-1" />
                <ul className="mt-4 space-y-1 border-t border-line pt-3 text-xs text-subtle">
                  {managedPlan.unavailable.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Cross className="text-subtle/70" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-4">
                  <a
                    href={MANAGED_MAILTO}
                    className="block w-full rounded-[3px] border border-lineStrong py-2 text-center text-sm font-semibold text-heading transition-colors hover:border-brand/50 hover:text-brandLight"
                  >
                    Request a managed period
                  </a>
                  <p className="mt-2 text-center text-[10.5px] text-subtle">
                    Invoiced, no card. We take the call before invoicing — if the scope does not fit,
                    we say so.
                  </p>
                </div>
              </div>

              <div className="relative flex flex-col overflow-hidden rounded-[3px] border border-brand/40 bg-panel p-6">
                <span aria-hidden className="absolute inset-x-0 top-0 h-[2px] bg-brand" />
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-heading">
                    {retainerPlan.name}
                  </h3>
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-brandLight">
                    Recurring
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-[2.1rem] font-semibold leading-none tracking-[-0.03em] text-heading">
                    {retainerPlan.price}
                  </span>
                  <span className="text-[11px] text-subtle">{retainerPlan.unit}</span>
                </div>
                <p className="mt-2 font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">
                  {retainerPlan.note}
                </p>
                <p className="mb-4 mt-3 text-[12.5px] leading-relaxed text-muted">{retainerPlan.description}</p>
                <ul className="space-y-1.5 text-xs text-body">
                  {retainerPlan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Tick className="text-brandLight" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex-1" />
                <ul className="mt-4 space-y-1 border-t border-line pt-3 text-xs text-subtle">
                  {retainerPlan.unavailable.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Cross className="text-subtle/70" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-4">
                  <a
                    href={RETAINER_MAILTO}
                    className="block w-full rounded-[3px] bg-brand py-2 text-center text-sm font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6]"
                  >
                    Start a monthly retainer
                  </a>
                  <p className="mt-2 text-center text-[10.5px] text-subtle">
                    Invoiced monthly, no card stored. Cancel with 15 days&apos; notice.
                  </p>
                </div>
              </div>

              <div className="rounded-[3px] border border-line bg-panel p-6">
                <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-heading">
                  What one managed month actually contains
                </h3>
                <ol className="mt-4 space-y-4">
                  {[
                    {
                      t: 'Day 0 — kickoff call',
                      d: 'Thirty minutes. You list the domains, we confirm ownership of each one with a DNS TXT record before anything is sent at it.',
                    },
                    {
                      t: 'Day 1 — baseline scan and triage',
                      d: 'A full scan on every domain in scope. Each finding is read by hand: duplicates merged, false positives removed, severity re-checked against the response.',
                    },
                    {
                      t: 'Day 2 to 3 — written report',
                      d: 'A one-page summary for whoever signs the invoice, then one page per finding: what it is, the request and response behind it, and the fix in plain language.',
                    },
                    {
                      t: 'After you fix — re-verification',
                      d: 'We re-scan the same assets and mark each finding closed with fresh evidence, or tell you it is still there. That second pass is included, not an extra.',
                    },
                  ].map((s) => (
                    <li key={s.t} className="border-l border-line pl-4">
                      <p className="text-[12.5px] font-semibold text-heading">{s.t}</p>
                      <p className="mt-1 text-[12px] leading-relaxed text-muted">{s.d}</p>
                    </li>
                  ))}
                </ol>
                <p className="mt-5 border-t border-line pt-4 text-[12px] leading-relaxed text-muted">
                  This is not a penetration test. Nothing is exploited, no credentials are tested and
                  no customer data is accessed — the same read-only rule as every other plan, enforced
                  in the engine rather than promised in a contract.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-subtle text-xs font-mono uppercase tracking-wider">
            <span>
              Payment ·{' '}
              {cardReady && USDT_ADDRESS_FORMAT_OK
                ? 'Card or USDT (TRC20)'
                : cardReady
                  ? `Card (${cardProvider})`
                  : USDT_ADDRESS_FORMAT_OK
                    ? 'USDT (TRC20)'
                    : /* Nothing works: the strip used to fall through to "USDT (TRC20)" here, advertising
                         a method the checkout above has just refused to offer. */
                      'Invoice by email'}
            </span>
            <span className="text-subtle">/</span>
            <span>
              {cardReady
                ? 'Activation · automatic'
                : USDT_ADDRESS_FORMAT_OK
                  ? 'Activation · verified on-chain'
                  : 'Activation · manual review'}
            </span>
            <span className="text-subtle">/</span>
            <span>Scope · external exposure only</span>
          </div>
          <p className="mt-4 text-center text-[10px] text-subtle">Every finding is reported with the request and response that produced it.</p>
        </div>
      </section>

      {modalOpen && selectedPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-heading/40 backdrop-blur-sm p-4" onClick={() => setModalOpen(false)}>
          <div
            className="relative w-full max-w-md overflow-y-auto rounded-[3px] border border-lineStrong bg-panel p-8 shadow-2xl max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Close"
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center text-subtle transition-colors hover:text-heading"
            >
              <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-3.5 w-3.5">
                <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
              </svg>
            </button>
            {step === 'form' && (
              <>
                <h2 className="mb-1 text-[1.6rem]  leading-tight tracking-[-0.01em]  font-semibold">{selectedPlan.name} plan</h2>
                <p className="text-muted text-sm mb-6">
                  {selectedPlan.price} · 30 days of access, charged once
                </p>
                {verifyError && <div className="text-danger bg-dangerSoft border border-danger/25 rounded-[3px] px-3 py-2 text-sm mb-3">{verifyError}</div>}
                <form onSubmit={submitLead} className="space-y-4">
                  <div>
                    <label className="block text-sm text-muted mb-1">Full Name *</label>
                    <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className="w-full px-4 py-3 rounded-[3px] bg-canvas border border-lineStrong focus:outline-none focus:ring-2 focus:ring-brand/25 text-heading" placeholder="John Doe" />
                  </div>
                  <div>
                    <label className="block text-sm text-muted mb-1">Email *</label>
                    <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required className="w-full px-4 py-3 rounded-[3px] bg-canvas border border-lineStrong focus:outline-none focus:ring-2 focus:ring-brand/25 text-heading" placeholder="john@company.com" />
                  </div>
                  <div>
                    <label className="block text-sm text-muted mb-1">Company</label>
                    <input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className="w-full px-4 py-3 rounded-[3px] bg-canvas border border-lineStrong focus:outline-none focus:ring-2 focus:ring-brand/25 text-heading" placeholder="Acme Inc" />
                  </div>
                  <button type="submit" disabled={formSubmitting} className="w-full rounded-[3px] bg-brand py-3 font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6] disabled:opacity-50">
                    {formSubmitting ? 'Processing...' : USDT_ADDRESS_FORMAT_OK || cardReady ? 'Continue to Payment' : 'Continue'}
                  </button>
                </form>
              </>
            )}

            {step === 'payment' && (
              <>
                <div className="text-center mb-6">
                  <div className="w-12 h-12 bg-brandSoft rounded-full flex items-center justify-center mx-auto mb-3">
                    <svg className="w-6 h-6 text-brandLight" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                  </div>
                  <h2 className="text-[1.6rem]  tracking-[-0.01em]  font-semibold">Complete your payment</h2>
                  <p className="text-muted text-sm">{selectedPlan.name} — {selectedPlan.price}</p>
                </div>

                {verifyError && (
                  <div className="mb-4 rounded-[3px] border border-danger/25 bg-dangerSoft px-3 py-2 text-sm text-danger">{verifyError}</div>
                )}

                <div className="space-y-4">
                  {cardReady && (
                    <div className="bg-canvas border border-line rounded-[3px] p-4">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">Pay by card</span>
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">{cardProvider}</span>
                      </div>
                      {paddle?.sandbox && (
                        <p className="mb-3 rounded-[3px] border border-lineStrong px-3 py-2 text-xs leading-relaxed text-muted">
                          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">Test mode</span>{' '}
                          — this checkout runs on {cardProvider}&apos;s sandbox. Test cards only: a real card is never
                          charged here.
                        </p>
                      )}
                      <p className="mb-3 text-xs leading-relaxed text-muted">
                        {selectedPlan.price} for 30 days. One-time payment, no auto-renewal, and a 14-day money-back
                        guarantee — see the <Link href="/refund" className="underline underline-offset-2">refund policy</Link>. You
                        enter your card on {cardProvider}&apos;s secure checkout, never on this site. The plan activates as soon as
                        the payment is confirmed.
                      </p>
                      <button
                        type="button"
                        onClick={startCardCheckout}
                        disabled={checkoutLoading}
                        className="w-full rounded-[3px] bg-brand py-3 font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6] disabled:opacity-50"
                      >
                        {checkoutLoading ? 'Opening checkout…' : `Pay ${selectedPlan.price} by card`}
                      </button>
                    </div>
                  )}

                  {cardReady && USDT_ADDRESS_FORMAT_OK && (
                    <div className="flex items-center gap-3" aria-hidden>
                      <span className="h-px flex-1 bg-line" />
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">or</span>
                      <span className="h-px flex-1 bg-line" />
                    </div>
                  )}

                  {USDT_ADDRESS_FORMAT_OK ? (
                    <div className="bg-canvas border border-line rounded-[3px] p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-lg">₿</span>
                        <span className="font-semibold text-sm">USDT (TRC20)</span>
                      </div>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between items-center">
                          <span className="text-muted">Address:</span>
                          <div className="flex items-center gap-2">
                            <span className="text-heading font-mono text-xs">{USDT_TRC20_ADDRESS}</span>
                            <button onClick={() => copyText(USDT_TRC20_ADDRESS)} className="text-brandLight text-xs hover:text-brandLight">Copy</button>
                          </div>
                        </div>
                        <div className="flex justify-between"><span className="text-muted">Network:</span><span className="text-heading">TRC20 (Tron)</span></div>
                        <div className="flex justify-between"><span className="text-muted">Amount:</span><span className="text-heading">{selectedPlan.price} USDT</span></div>
                      </div>
                    </div>
                  ) : !cardReady ? (
                    <div className="bg-warnSoft border border-warn/25 rounded-[3px] p-4">
                      <p className="text-warn text-sm">
                        Online checkout is temporarily unavailable. Email{' '}
                        <span className="font-bold">destek@shadowsurface.app</span> with the plan you want and your account will be activated manually.
                      </p>
                    </div>
                  ) : null}

                  {USDT_ADDRESS_FORMAT_OK && (
                    <div className="bg-brandSoft border border-brand/20 rounded-[3px] p-4">
                      <p className="text-brandLight text-sm text-center">
                        Enter the transaction hash on the next step to activate instantly. If it does not verify, email the hash to <span className="font-bold">destek@shadowsurface.app</span>.
                      </p>
                    </div>
                  )}
                </div>

                {USDT_ADDRESS_FORMAT_OK && (
                  <button
                    onClick={() => setStep('verify')}
                    className="mt-4 w-full rounded-[3px] bg-brand py-3 font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6]"
                  >
                    I Have Paid — Verify Now
                  </button>
                )}

                {!cardReady && !USDT_ADDRESS_FORMAT_OK && (
                  <a
                    href={`mailto:destek@shadowsurface.app?subject=${encodeURIComponent(
                      `Plan activation: ${selectedPlan.name} (${selectedPlan.price}, 30 days)`
                    )}&body=${encodeURIComponent(
                      `Name: ${form.name}\nCompany: ${form.company || '-'}\nEmail: ${form.email}\nPlan: ${selectedPlan.name}\n\nPlease activate this plan.`
                    )}`}
                    className="mt-4 block w-full rounded-[3px] bg-brand py-3 text-center font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6]"
                  >
                    Email to activate this plan
                  </a>
                )}
              </>
            )}

            {step === 'verify' && (
              <>
                <div className="text-center mb-6">
                  <div className="w-12 h-12 bg-brandSoft rounded-full flex items-center justify-center mx-auto mb-3">
                    <svg className="w-6 h-6 text-brandLight" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  </div>
                  <h2 className="text-[1.6rem]  tracking-[-0.01em]  font-semibold">Verify payment</h2>
                  <p className="text-muted text-sm">Enter your transaction hash (TxID) from TronScan</p>
                </div>
                <form onSubmit={verifyPayment} className="space-y-4">
                  {verifyError && <div className="text-danger bg-dangerSoft border border-danger/25 rounded-[3px] px-3 py-2 text-sm">{verifyError}</div>}
                  <div>
                    <label className="block text-sm text-muted mb-1">Transaction Hash (TxID) *</label>
                    <input value={txHash} onChange={(e) => setTxHash(e.target.value)} required placeholder="abcd1234..." className="w-full px-4 py-3 rounded-[3px] bg-canvas border border-lineStrong focus:outline-none focus:ring-2 focus:ring-brand/25 text-heading font-mono text-sm" />
                  </div>
                  <button type="submit" disabled={verifyLoading} className="w-full py-3 rounded-[3px] bg-brand hover:bg-[#3EE0A6] text-[#04140C] font-semibold disabled:opacity-50 transition-colors">
                    {verifyLoading ? 'Verifying...' : 'Verify & Activate'}
                  </button>
                  <button type="button" onClick={() => setStep('payment')} className="w-full py-2 text-muted text-sm hover:text-heading transition-colors">
                    Back to payment info
                  </button>
                </form>
              </>
            )}

            {step === 'success' && (
              <div className="text-center py-4">
                <div className="w-16 h-16 bg-brandSoft rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-brandLight" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                </div>
                <h2 className="text-[1.8rem] font-normal tracking-[-0.01em] text-brandLight">Payment verified</h2>
                <p className="text-muted text-sm mt-2">Your {selectedPlan?.name} plan is now active.</p>
                {tempPassword && (
                  <div className="mt-4 text-left bg-canvas border border-line rounded-[3px] p-4">
                    <p className="text-xs text-muted mb-1">One-time password for {form.email}</p>
                    <div className="flex items-center justify-between gap-3">
                      <code className="font-mono text-brandLight text-sm break-all">{tempPassword}</code>
                      <button onClick={() => copyText(tempPassword)} className="text-brandLight text-xs shrink-0 hover:text-brandLight">Copy</button>
                    </div>
                    <p className="text-[11px] text-subtle mt-2">Sign in with this password and change it in Settings. It is shown only once.</p>
                  </div>
                )}
                <a href="/login" className="mt-6 inline-block px-6 py-2.5 rounded-[3px] bg-brand hover:bg-[#3EE0A6] text-[#04140C] font-semibold">Go to Dashboard</a>
              </div>
            )}
          </div>
        </div>
      )}

      <MarketingFooter />
    </div>
  );
}
