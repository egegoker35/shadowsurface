import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import MarketingFooter from '@/components/landing/MarketingFooter';
import { operatorDisclosure } from '@/lib/legal';

// The operator line is read from the environment per request, so filling in the trade registration
// changes the Terms on the next request instead of on the next deploy.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Terms of Service | ShadowSurface',
  description: 'The terms that govern use of the ShadowSurface platform, including authorised scanning and acceptable use.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-canvas text-body">
      <Navbar />
      <div className="max-w-3xl mx-auto pt-32 pb-20 px-4">
        <h1 className="text-[2.1rem]  leading-[1.12] tracking-[-0.03em]  mb-6 font-semibold">Terms of Service</h1>
        <div className="space-y-6 text-body leading-relaxed">
          {/* A fixed date, not `new Date()`: the previous line re-dated the document on every
              request, so the Terms claimed to have been revised daily and a reader had no way to
              know which version they had agreed to. */}
          <p>Last updated: 20 December 2026</p>

          <section>
            <h2 className="text-xl font-semibold text-heading mb-2">1. Acceptance of Terms</h2>
            <p>By accessing or using ShadowSurface, you agree to be bound by these Terms of Service. If you do not agree, you may not use the service.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-heading mb-2">2. Use of Service</h2>
            <p>ShadowSurface is an external exposure visibility platform: it reports what a domain you control makes visible to the public internet. You may only scan domains and IP addresses that you own or have explicit written authorization to test. Unauthorized scanning of third-party assets is strictly prohibited, and the service enforces this by requiring a DNS ownership record before a domain is scanned.</p>
            <p className="mt-2">Scans are external and non-intrusive: they read what the target exposes to the internet and do not attempt to exploit it. They are not a penetration test and do not replace one.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-heading mb-2">3. Account Responsibilities</h2>
            <p>You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-heading mb-2">4. Acceptable use and enforcement</h2>
            <p>You must not use the service to scan any domain or IP address you do not own or have written permission to test, to hide who is behind a scan, to get around rate limits or access controls, or to break any law. Ownership is checked with a DNS record before a scan runs.</p>
            <p className="mt-2">If we have reasonable grounds to believe an account is being used for unauthorised scanning, abuse, or any breach of these terms, we may suspend or close that account immediately. Where an account is closed for such a breach, the unused part of the period is not refunded, and suspected unlawful activity may be reported to the competent authorities.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-heading mb-2">5. Plans, Payment and Refunds</h2>
            <p>A self-serve plan is a single 30-day period, charged once. It does not renew automatically, no card is stored for future charges, and the account returns to the Free plan when the period ends unless another period is purchased.</p>
            <p className="mt-2">A Managed period is a single 30-day engagement of the same length. It is invoiced once, before the work starts, rather than charged to a stored card; it does not renew and nothing is taken automatically.</p>
            {/* The processor is described, not named. Naming one here is a promise the business cannot
                keep while its card account is still being approved, and a legal page that promises a
                processor the customer will not see at checkout is a false statement. The provider is
                named at checkout and on the invoice, which is where the customer actually reads it. */}
            <p className="mt-2">Card payments are processed by a third-party payment provider acting as merchant of record: it is named at checkout and on your invoice, appears on your statement, calculates and remits any sales tax or VAT due, and issues the invoice. Crypto payments are accepted in USDT (TRC20) and are settled on-chain.</p>
            <p className="mt-2">A plan is activated only after the payment is confirmed — by the payment provider for card payments, or after on-chain verification for crypto. Refunds are governed by the <Link href="/refund" className="text-brandLight underline underline-offset-2">Refund &amp; Cancellation Policy</Link>, which includes a 14-day money-back guarantee on a first purchase and the statutory withdrawal right for consumers in the EU, EEA and UK. Nothing in these terms removes a right a consumer has under the mandatory law of their own country, including Turkish consumer protection and distance-selling rules.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-heading mb-2">6. Limitation of Liability</h2>
            <p>ShadowSurface is provided &quot;as is&quot; without warranties of any kind. We are not liable for damages arising from the use or inability to use the service.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-heading mb-2">7. Changes to These Terms</h2>
            <p>Material changes are announced on this page and, for account holders, by email before they take effect. Continuing to use the service after a change means the updated terms apply.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-heading mb-2">8. Who you are contracting with</h2>
            {/* Terms of Service that never name the counterparty are not enforceable in any useful
                sense: the reader has no way to know who they agreed with. The sentence comes from the
                same function the about page uses, so the two pages cannot drift apart. */}
            <p>{operatorDisclosure()}</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-heading mb-2">9. Contact</h2>
            <p>For legal inquiries, contact <span className="text-brand">legal@shadowsurface.app</span>. For billing, <span className="text-brand">billing@shadowsurface.app</span>.</p>
          </section>
        </div>
      </div>
      <MarketingFooter />
    </div>
  );
}
