'use client';
import { useEffect, useState } from 'react';
import Navbar from '@/components/Navbar';
import { USDT_TRC20_ADDRESS, USDT_ADDRESS_FORMAT_OK } from '@/lib/usdtAddress';
import MarketingFooter from '@/components/landing/MarketingFooter';

const plans = [
  {
    name: 'Free',
    price: '$0',
    period: '/month',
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
    period: '/month',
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
    period: '/month',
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
  {
    name: 'Enterprise',
    price: '$1,999',
    period: '/month',
    planId: 'enterprise',
    description: 'For MSSPs and large orgs that need scale.',
    features: [
      'Unlimited users',
      '100 scans/hour, unlimited/month',
      'All scan types',
      'Port Scan (top 100 ports)',
      'Subdomain Only + CVE + Cloud + Full',
      'Bulk Scan (up to 50 domains)',
      'Full REST API access',
      'Dedicated onboarding',
      'Report export (print / PDF)',
    ],
    unavailable: [],
  },
];

// One accent per tier. The bar, the plan name and the tick marks carry the hue; the body copy
// stays neutral so the cards are still readable side by side.
const PLAN_ACCENT: Record<string, { bar: string; name: string; check: string; card: string; cta: string }> = {
  free: {
    bar: 'bg-brand/25',
    name: 'text-heading/60',
    check: 'text-subtle',
    card: 'border-line hover:border-lineStrong',
    cta: 'border border-lineStrong text-heading hover:border-lineStrong',
  },
  starter: {
    bar: 'bg-info',
    name: 'text-info',
    check: 'text-info',
    card: 'border-line hover:border-info/30',
    cta: 'border border-info/25 bg-infoSoft text-heading hover:bg-info/20',
  },
  professional: {
    bar: 'bg-brand',
    name: 'text-brand',
    check: 'text-brand',
    card: 'border-brand/50 ring-1 ring-brand/15 hover:border-brand/70',
    cta: 'bg-brand text-white hover:bg-brandLight shadow-lg shadow-brand/20',
  },
  enterprise: {
    bar: 'bg-[#9C5A32]',
    name: 'text-[#9C5A32]',
    check: 'text-[#9C5A32]',
    card: 'border-line hover:border-[#9C5A32]/30',
    cta: 'border border-[#9C5A32]/25 bg-[#F8EFE7] text-heading hover:bg-[#9C5A32]/20',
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

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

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

  const copyText = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="min-h-screen bg-canvas text-body">
      <Navbar />
      <section className="pt-32 pb-20 px-4">
        <div className="max-w-6xl mx-auto text-center">
          <div className="mb-5 flex items-center justify-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-subtle">
            <span aria-hidden className="h-1.5 w-1.5 bg-brand" />
            <span aria-hidden className="h-1.5 w-1.5 bg-info" />
            <span aria-hidden className="h-1.5 w-1.5 bg-[#9C5A32]" />
            <span className="ml-1">Plans and limits</span>
          </div>
          <h1 className="mb-4 font-serif text-[2.5rem] font-normal leading-[1.08] tracking-[-0.02em] text-heading sm:text-[3.1rem]">
            Simple, transparent pricing
          </h1>
          {USDT_ADDRESS_FORMAT_OK ? (
            <p className="mx-auto mb-12 max-w-2xl text-lg text-muted">
              Pay with crypto. No hidden fees. Cancel anytime.
            </p>
          ) : (
            <div className="mx-auto mb-10 flex max-w-xl items-start gap-2.5 border border-warn/25 bg-warnSoft px-4 py-3 text-left">
              <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-warn" />
              <p className="text-[12.5px] leading-relaxed text-warn">
                Online checkout is paused while the payment wallet is updated. Email{' '}
                <a href="mailto:egegoker35@gmail.com" className="underline underline-offset-2">
                  egegoker35@gmail.com
                </a>{' '}
                and the plan is activated manually.
              </p>
            </div>
          )}

          <h2 className="sr-only">Plans</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 max-w-7xl mx-auto">
            {plans.map((plan) => {
              const acc = PLAN_ACCENT[plan.planId];
              return (
              <div key={plan.name} className={`relative flex h-full flex-col overflow-hidden rounded-[3px] border bg-panel p-5 pt-6 text-left transition-colors ${acc.card}`}>
                <span aria-hidden className={`absolute inset-x-0 top-0 h-[2px] ${acc.bar}`} />
                <h3 className={`text-sm font-bold mb-1 uppercase tracking-wider ${acc.name}`}>{plan.name}</h3>
                <div className="text-2xl font-bold mb-1">{plan.price}<span className="text-xs font-normal text-muted">{plan.period}</span></div>
                <p className="text-muted text-xs mb-3 leading-relaxed">{plan.description}</p>
                <ul className="space-y-1.5 text-xs text-body">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2"><Tick className={acc.check} /><span>{f}</span></li>
                  ))}
                </ul>
                {plan.unavailable.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-line pt-3 text-xs text-subtle">
                    {plan.unavailable.map((f) => (
                      <li key={f} className="flex items-start gap-2"><Cross className="text-subtle/70" /><span>{f}</span></li>
                    ))}
                  </ul>
                )}
                <div className="flex-1" />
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

          <div className="mt-12 flex flex-wrap justify-center gap-x-6 gap-y-2 text-subtle text-xs font-mono uppercase tracking-wider">
            <span>Payment · USDT (TRC20)</span>
            <span className="text-subtle">/</span>
            <span>Activation · verified on-chain</span>
            <span className="text-subtle">/</span>
            <span>Scope · external surface only</span>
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
                <h2 className="mb-1 font-serif text-[1.6rem] font-normal leading-tight tracking-[-0.01em] text-heading">{selectedPlan.name} plan</h2>
                <p className="text-muted text-sm mb-6">{selectedPlan.price} / month</p>
                {verifyError && <div className="text-danger bg-dangerSoft border border-danger/25 rounded-lg px-3 py-2 text-sm mb-3">{verifyError}</div>}
                <form onSubmit={submitLead} className="space-y-4">
                  <div>
                    <label className="block text-sm text-muted mb-1">Full Name *</label>
                    <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className="w-full px-4 py-3 rounded-lg bg-canvas border border-lineStrong focus:outline-none focus:ring-2 focus:ring-brand/25 text-heading" placeholder="John Doe" />
                  </div>
                  <div>
                    <label className="block text-sm text-muted mb-1">Email *</label>
                    <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required className="w-full px-4 py-3 rounded-lg bg-canvas border border-lineStrong focus:outline-none focus:ring-2 focus:ring-brand/25 text-heading" placeholder="john@company.com" />
                  </div>
                  <div>
                    <label className="block text-sm text-muted mb-1">Company</label>
                    <input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className="w-full px-4 py-3 rounded-lg bg-canvas border border-lineStrong focus:outline-none focus:ring-2 focus:ring-brand/25 text-heading" placeholder="Acme Inc" />
                  </div>
                  <button type="submit" disabled={formSubmitting} className="w-full rounded-[3px] bg-brand py-3 font-semibold text-white transition-colors hover:bg-brandLight disabled:opacity-50">
                    {formSubmitting ? 'Processing...' : USDT_ADDRESS_FORMAT_OK ? 'Continue to Payment' : 'Continue'}
                  </button>
                </form>
              </>
            )}

            {step === 'payment' && (
              <>
                <div className="text-center mb-6">
                  <div className="w-12 h-12 bg-brandSoft rounded-full flex items-center justify-center mx-auto mb-3">
                    <svg className="w-6 h-6 text-brand" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                  </div>
                  <h2 className="font-serif text-[1.6rem] font-normal tracking-[-0.01em] text-heading">Complete your payment</h2>
                  <p className="text-muted text-sm">{selectedPlan.name} — {selectedPlan.price}</p>
                </div>

                <div className="space-y-4">
                  {USDT_ADDRESS_FORMAT_OK ? (
                    <div className="bg-canvas border border-line rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-lg">₿</span>
                        <span className="font-semibold text-sm">USDT (TRC20)</span>
                      </div>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between items-center">
                          <span className="text-muted">Address:</span>
                          <div className="flex items-center gap-2">
                            <span className="text-heading font-mono text-xs">{USDT_TRC20_ADDRESS}</span>
                            <button onClick={() => copyText(USDT_TRC20_ADDRESS)} className="text-brand text-xs hover:text-brand">Copy</button>
                          </div>
                        </div>
                        <div className="flex justify-between"><span className="text-muted">Network:</span><span className="text-heading">TRC20 (Tron)</span></div>
                        <div className="flex justify-between"><span className="text-muted">Amount:</span><span className="text-heading">{selectedPlan.price} USDT</span></div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-warnSoft border border-warn/25 rounded-xl p-4">
                      <p className="text-warn text-sm">
                        Online checkout is paused while the payment wallet is being reconfigured. Email{' '}
                        <span className="font-bold">egegoker35@gmail.com</span> with the plan you want and your account will be activated manually.
                      </p>
                    </div>
                  )}

                  {USDT_ADDRESS_FORMAT_OK && (
                    <div className="bg-brandSoft border border-brand/20 rounded-xl p-4">
                      <p className="text-brand text-sm text-center">
                        Enter the transaction hash on the next step to activate instantly. If it does not verify, email the hash to <span className="font-bold">egegoker35@gmail.com</span>.
                      </p>
                    </div>
                  )}
                </div>

                {USDT_ADDRESS_FORMAT_OK ? (
                  <button
                    onClick={() => setStep('verify')}
                    className="mt-4 w-full rounded-[3px] bg-brand py-3 font-semibold text-white transition-colors hover:bg-brandLight"
                  >
                    I Have Paid — Verify Now
                  </button>
                ) : (
                  <a
                    href={`mailto:egegoker35@gmail.com?subject=${encodeURIComponent(
                      `Plan activation: ${selectedPlan.name} (${selectedPlan.price}/month)`
                    )}&body=${encodeURIComponent(
                      `Name: ${form.name}\nCompany: ${form.company || '-'}\nEmail: ${form.email}\nPlan: ${selectedPlan.name}\n\nPlease activate this plan.`
                    )}`}
                    className="mt-4 block w-full rounded-[3px] bg-brand py-3 text-center font-semibold text-white transition-colors hover:bg-brandLight"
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
                    <svg className="w-6 h-6 text-brand" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  </div>
                  <h2 className="font-serif text-[1.6rem] font-normal tracking-[-0.01em] text-heading">Verify payment</h2>
                  <p className="text-muted text-sm">Enter your transaction hash (TxID) from TronScan</p>
                </div>
                <form onSubmit={verifyPayment} className="space-y-4">
                  {verifyError && <div className="text-danger bg-dangerSoft border border-danger/25 rounded-lg px-3 py-2 text-sm">{verifyError}</div>}
                  <div>
                    <label className="block text-sm text-muted mb-1">Transaction Hash (TxID) *</label>
                    <input value={txHash} onChange={(e) => setTxHash(e.target.value)} required placeholder="abcd1234..." className="w-full px-4 py-3 rounded-lg bg-canvas border border-lineStrong focus:outline-none focus:ring-2 focus:ring-brand/25 text-heading font-mono text-sm" />
                  </div>
                  <button type="submit" disabled={verifyLoading} className="w-full py-3 rounded-lg bg-brand hover:bg-brandLight text-white font-semibold disabled:opacity-50 transition-colors">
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
                  <svg className="w-8 h-8 text-brand" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                </div>
                <h2 className="font-serif text-[1.8rem] font-normal tracking-[-0.01em] text-brand">Payment verified</h2>
                <p className="text-muted text-sm mt-2">Your {selectedPlan?.name} plan is now active.</p>
                {tempPassword && (
                  <div className="mt-4 text-left bg-canvas border border-line rounded-xl p-4">
                    <p className="text-xs text-muted mb-1">One-time password for {form.email}</p>
                    <div className="flex items-center justify-between gap-3">
                      <code className="font-mono text-brand text-sm break-all">{tempPassword}</code>
                      <button onClick={() => copyText(tempPassword)} className="text-brand text-xs shrink-0 hover:text-brand">Copy</button>
                    </div>
                    <p className="text-[11px] text-subtle mt-2">Sign in with this password and change it in Settings. It is shown only once.</p>
                  </div>
                )}
                <a href="/login" className="mt-6 inline-block px-6 py-2.5 rounded-lg bg-brand hover:bg-brandLight text-white font-semibold">Go to Dashboard</a>
              </div>
            )}
          </div>
        </div>
      )}

      <MarketingFooter />
    </div>
  );
}
