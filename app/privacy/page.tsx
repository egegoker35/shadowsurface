import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import MarketingFooter from '@/components/landing/MarketingFooter';
import { LEGAL_ENTITY, legalEntityConfigured } from '@/lib/legal';
import { FOUNDER } from '@/lib/founder';

export const metadata: Metadata = {
  title: 'Privacy Policy | ShadowSurface',
  description:
    'Who is responsible for your data, what is collected, the legal basis for each purpose, how long it is kept, who else sees it, and how to exercise your rights.',
  alternates: { canonical: '/privacy' },
};

/**
 * The previous version was five paragraphs and answered none of the questions a regulator or a
 * payment provider asks: who the controller is, on what legal basis data is processed, how long it
 * is kept, which processors see it, and where it goes. It also printed `new Date()` as its
 * "last updated" line, which silently claimed the policy had been revised that same day on every
 * visit — a legal document whose date moves is a document nobody can rely on.
 *
 * The text below describes what the code actually does, checked against the schema and the
 * services the deployment talks to. Where a value is a commitment rather than an observation (the
 * retention numbers), it is a commitment the operator is expected to keep.
 */
// Bumped when the card processor changed: a policy that names a different processor than the one
// a customer sees at checkout is worse than one that names none at all.
const LAST_UPDATED = '20 December 2026';

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-canvas text-body">
      <Navbar />
      <div className="mx-auto max-w-3xl px-4 pb-20 pt-32">
        <h1 className="mb-3 text-[2.1rem] font-semibold leading-[1.12] tracking-[-0.03em]">
          Privacy Policy
        </h1>
        <p className="mb-10 text-sm text-muted">Last updated: {LAST_UPDATED}</p>

        <div className="space-y-9 leading-relaxed">
          <p className="text-[15px]">
            ShadowSurface scans a domain you tell us you own and reports what it finds exposed. This
            page explains what that involves for your data: what is collected, why, for how long,
            who else processes it, and what you can ask us to do about it.
          </p>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">1. Who is responsible</h2>
            <p>
              The data controller is{' '}
              {/* A privacy policy that names no controller is not a privacy policy: the whole point
                  of the section is that a person can be identified and written to. When the trade
                  registration is not configured yet, name the individual rather than saying
                  "the operator of this service", which identifies nobody. */}
              {legalEntityConfigured ? (
                <>
                  <strong className="text-heading">{LEGAL_ENTITY.name}</strong>, a business registered
                  in {LEGAL_ENTITY.country}, at {LEGAL_ENTITY.address}
                  {LEGAL_ENTITY.taxId ? <>, tax number {LEGAL_ENTITY.taxId}</> : null}
                </>
              ) : (
                <>
                  <strong className="text-heading">{FOUNDER.name}</strong>, an individual operating
                  from {FOUNDER.location}
                </>
              )}
              . For anything on this page, or to exercise a right described in section 8, write to{' '}
              <span className="text-brandLight">privacy@shadowsurface.app</span>. We answer within 30
              days.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">2. What we collect</h2>
            <ul className="space-y-2">
              <li>
                <strong className="text-heading">Account.</strong> Email address, a password stored
                only as a bcrypt hash, your organization name, your role, and whether the address has
                been verified. You can sign in with a password or with Google; we never see your
                Google password.
              </li>
              <li>
                <strong className="text-heading">Scan data.</strong> The domains you add, a
                verification token placed in DNS to prove you control them, and the results of each
                scan: discovered subdomains, IP addresses, open ports, service banners, TLS
                certificate details, HTTP security headers, DNS records, and the findings generated
                from them.
              </li>
              <li>
                <strong className="text-heading">Payment records.</strong> Plan, amount, currency,
                date, the payment provider&apos;s transaction reference, and the email the receipt
                went to. Card numbers never reach this site — they are entered on the payment
                provider&apos;s own checkout.
              </li>
              <li>
                <strong className="text-heading">Technical logs.</strong> IP address, browser user
                agent, timestamps and the endpoint called, kept for rate limiting, abuse detection
                and diagnosing failures.
              </li>
              <li>
                <strong className="text-heading">Messages.</strong> Whatever you send to our support
                or sales addresses, including your name and company if you include them.
              </li>
            </ul>
            <p className="mt-3">
              A scan reads what a target publishes to the internet: DNS, TLS, HTTP headers and the
              services answering on it. It does not attempt to exploit anything and it does not
              collect data about your own customers or end users. The results describe infrastructure,
              not people.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">
              3. What we deliberately do not do
            </h2>
            <ul className="space-y-1.5">
              <li>We do not sell your data, and we do not share it for advertising.</li>
              <li>We do not run third-party analytics, advertising or session-recording scripts.</li>
              <li>We do not scan a domain you have not verified as yours.</li>
              <li>We do not read your email or your Google account beyond the address you sign in with.</li>
            </ul>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">4. Why we process it, and on what basis</h2>
            <div className="overflow-hidden rounded-[3px] border border-line">
              <table className="w-full text-left text-[13.5px]">
                <thead className="border-b border-line bg-panel text-[11px] uppercase tracking-[0.1em] text-subtle">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Purpose</th>
                    <th className="px-4 py-2.5 font-semibold">Legal basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr>
                    <td className="px-4 py-2.5">Creating and running your account, performing scans, producing reports</td>
                    <td className="px-4 py-2.5 text-muted">Performance of a contract</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Verifying you own a domain before scanning it</td>
                    <td className="px-4 py-2.5 text-muted">Performance of a contract</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Keeping the service secure: rate limiting, abuse and fraud prevention, debugging</td>
                    <td className="px-4 py-2.5 text-muted">Legitimate interest</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Invoices, receipts and tax records</td>
                    <td className="px-4 py-2.5 text-muted">Legal obligation</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Product and security email, if you asked for it</td>
                    <td className="px-4 py-2.5 text-muted">Consent — withdraw at any time</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[13.5px] text-muted">
              Where we rely on legitimate interest, it is limited to keeping the service working and
              safe; it never extends to marketing, and you can object at any time using the address in
              section 8.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">5. How long we keep it</h2>
            <div className="overflow-hidden rounded-[3px] border border-line">
              <table className="w-full text-left text-[13.5px]">
                <thead className="border-b border-line bg-panel text-[11px] uppercase tracking-[0.1em] text-subtle">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Data</th>
                    <th className="px-4 py-2.5 font-semibold">Retention</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr>
                    <td className="px-4 py-2.5">Account and scan results</td>
                    <td className="px-4 py-2.5 text-muted">Until you delete the account, then removed within 30 days</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Payment and invoice records</td>
                    <td className="px-4 py-2.5 text-muted">10 years, as tax law requires — kept even after account deletion</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Rate-limit counters</td>
                    <td className="px-4 py-2.5 text-muted">Minutes to hours, then expire automatically</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Request logs with IP address</td>
                    <td className="px-4 py-2.5 text-muted">Up to 30 days</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Support email</td>
                    <td className="px-4 py-2.5 text-muted">Up to 2 years after the last exchange</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">6. Who else processes it</h2>
            <p className="mb-3">
              We use a small number of service providers. Each one is bound by a data processing
              agreement and may use the data only to provide the service to us.
            </p>
            <div className="overflow-hidden rounded-[3px] border border-line">
              <table className="w-full text-left text-[13.5px]">
                <thead className="border-b border-line bg-panel text-[11px] uppercase tracking-[0.1em] text-subtle">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Provider</th>
                    <th className="px-4 py-2.5 font-semibold">What for</th>
                    <th className="px-4 py-2.5 font-semibold">Location</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr>
                    <td className="px-4 py-2.5">DigitalOcean</td>
                    <td className="px-4 py-2.5 text-muted">Application hosting and managed database</td>
                    <td className="px-4 py-2.5 text-muted">United States / EU</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Cloudflare</td>
                    <td className="px-4 py-2.5 text-muted">DNS, CDN, DDoS protection, email routing</td>
                    <td className="px-4 py-2.5 text-muted">United States</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Creem</td>
                    <td className="px-4 py-2.5 text-muted">Card payments as merchant of record, tax calculation</td>
                    <td className="px-4 py-2.5 text-muted">Estonia</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Resend</td>
                    <td className="px-4 py-2.5 text-muted">Verification and receipt email delivery</td>
                    <td className="px-4 py-2.5 text-muted">United States</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[13.5px]">
              Creem is the seller of record for card payments: it appears on your statement, issues
              the invoice, and handles card data and the related fraud checks under its own privacy
              policy. We receive the transaction reference, amount and the email you gave it — never
              your card number.
            </p>
            <p className="mt-2 text-[13.5px]">
              We may also disclose data where the law requires it, or where it is necessary to
              establish or defend a legal claim. We will tell you about such a request unless we are
              legally barred from doing so.
            </p>
            <p className="mt-2 text-[13.5px]">
              Business customers can ask for a data processing agreement (DPA) covering these
              providers and the safeguards below, at{' '}
              <span className="text-brandLight">privacy@shadowsurface.app</span>.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">7. Transfers outside your country</h2>
            <p>
              Some providers above process data in the United States. Those transfers rely on the
              European Commission&apos;s Standard Contractual Clauses, or on the provider&apos;s
              certification under the EU–US Data Privacy Framework where it applies. Where a transfer
              is not covered, we do not make it.
            </p>
            <p className="mt-2">
              For transfers subject to the Turkish Personal Data Protection Law (KVKK), we rely on the
              mechanisms provided for in KVKK Article 9 — a standard contractual clause, or explicit
              consent where the law requires it.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">8. Your rights</h2>
            <p className="mb-3">
              Under the GDPR, the UK GDPR and the Turkish Personal Data Protection Law (KVKK), you
              can ask us to:
            </p>
            <ul className="space-y-1.5">
              <li><strong className="text-heading">Access</strong> a copy of the data we hold about you.</li>
              <li><strong className="text-heading">Correct</strong> anything inaccurate.</li>
              <li><strong className="text-heading">Delete</strong> your account and the data attached to it.</li>
              <li><strong className="text-heading">Restrict or object</strong> to processing based on legitimate interest.</li>
              <li><strong className="text-heading">Receive your data</strong> in a portable, machine-readable format.</li>
              <li><strong className="text-heading">Withdraw consent</strong> for any email you opted into, without affecting what happened before.</li>
            </ul>
            <p className="mt-3">
              Write to <span className="text-brandLight">privacy@shadowsurface.app</span> from the
              address on the account; that is how we confirm the request is yours. We reply within 30
              days. You also have the right to complain to a supervisory authority — in Türkiye, the
              KVKK (<span className="text-brandLight">kvkk.gov.tr</span>); in the EU or UK, your
              national data protection authority.
            </p>
            <p className="mt-2">
              One limit: records kept to satisfy tax law, and data we must retain to defend a legal
              claim, survive an account deletion for as long as that obligation lasts.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">9. How it is protected</h2>
            <p>
              Traffic is served over TLS and the origin is only reachable through Cloudflare.
              Passwords are stored as bcrypt hashes and never in a form we could read back. Access to
              production data is limited to the operator and is not shared with other customers:
              every query is scoped to your organization. Scans run from our infrastructure against
              targets you have verified, and the results are visible only inside your account.
            </p>
            <p className="mt-2">
              No system is perfect. If a breach affected your data, we would notify the relevant
              authority within 72 hours of becoming aware of it, and tell you directly if the breach
              is likely to put you at risk.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">10. Cookies and local storage</h2>
            <p>
              This site sets no advertising or tracking cookies, which is why there is no cookie
              banner to dismiss. What is stored without asking is limited to what the service needs
              to work: our CDN provider Cloudflare sets one strictly-necessary security cookie,{' '}
              <code className="font-mono text-[12.5px] text-brandLight">__cf_bm</code> (about 30
              minutes), to tell human visitors from automated traffic, and an authentication token
              lives in your browser&apos;s local storage —{' '}
              <code className="font-mono text-[12.5px] text-brandLight">ss_token</code> for the
              dashboard and{' '}
              <code className="font-mono text-[12.5px] text-brandLight">ss_admin_token</code> for the
              admin console. Clearing site data signs you out; nothing else is affected.
            </p>
            <p className="mt-2">
              The card checkout is hosted by Creem on its own domain, and the browser leaves this
              site to complete it. It sets the cookies it needs to process a payment and prevent
              fraud, under its own cookie policy. Those cookies exist only while you are paying.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">11. Children</h2>
            <p>
              The service is sold to businesses and is not intended for anyone under 16. We do not
              knowingly hold data about children; if you believe a child has an account, tell us and
              it will be removed.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">12. Changes to this policy</h2>
            <p>
              If a change materially affects what we do with your data, it is announced on this page
              and, for account holders, by email before it takes effect. The date at the top is the
              date of the last substantive revision.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-xl font-semibold text-heading">13. Contact</h2>
            <p>
              Privacy and data requests:{' '}
              <span className="text-brandLight">privacy@shadowsurface.app</span>
              <br />
              Security reports: <span className="text-brandLight">security@shadowsurface.app</span>
              <br />
              Billing: <span className="text-brandLight">billing@shadowsurface.app</span>
            </p>
            <p className="mt-3 text-[13.5px]">
              Related documents:{' '}
              <Link href="/terms" className="text-brandLight underline underline-offset-2">
                Terms of Service
              </Link>
              ,{' '}
              <Link href="/refund" className="text-brandLight underline underline-offset-2">
                Refund &amp; Cancellation Policy
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
      <MarketingFooter />
    </div>
  );
}
