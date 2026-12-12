import type { Metadata } from 'next';
import Link from 'next/link';

import Navbar from '@/components/Navbar';
import MarketingFooter from '@/components/landing/MarketingFooter';
import { BOOKING_HREF, BOOKING_IS_EXTERNAL, BOOKING_LABEL, BOOKING_NOTE } from '@/lib/booking';

// Rendered per request so BOOKING_URL is read from the environment at runtime. These pages are
// static marketing copy and cost nothing to render; baking them at build time froze the booking
// link until the next deploy, which is exactly how a pasted scheduler URL silently fails to show.
export const dynamic = 'force-dynamic';

/**
 * The agency page sells one specific thing: cover for domains the agency did not build.
 *
 * An agency is a better buyer than a single company because one signature covers dozens of
 * domains, and because the person signing already has the client relationship — they do not need
 * to be convinced that exposure matters, only that checking it is cheap enough to fold into a
 * retainer. So the page leads with the conversation they are already having, not with the scanner.
 */
export const metadata: Metadata = {
  title: 'Exposure scanning for agencies · ShadowSurface',
  description:
    'Scan every client domain you manage from one account: subdomains, open ports, service versions, TLS and DNS weaknesses, with a report you can forward to the client. Read-only, ownership verified before the first scan.',
  alternates: { canonical: '/agencies' },
};

const PROBLEMS = [
  {
    q: '“Is our site secure?”',
    a: 'The client asks once a quarter, usually after a news story. Without a repeatable check the answer is a paragraph of reassurance, not a document.',
  },
  {
    q: '“We did not build that part.”',
    a: 'A staging server from a previous agency, a forgotten subdomain from a campaign, a marketing site on a different host. You inherited all of it.',
  },
  {
    q: '“Can you prove it before we sign?”',
    a: 'Prospects ask for evidence of how you work. A report with your name on it answers that in one attachment.',
  },
];

const INCLUDED = [
  'One account, up to 50 domains per scan',
  'Subdomain discovery from certificate transparency plus a 2,292-entry DNS dictionary',
  'Open ports, service versions and TLS configuration per host',
  'Missing security headers, SPF/DMARC/DNSSEC gaps and cloud storage misconfiguration',
  'CVE matching only where the version was actually detected',
  'A shareable report link per client — they open it without an account',
  'Print / PDF export with the evidence behind every finding',
];

const NOT_INCLUDED = [
  'Exploitation or penetration testing',
  'Authenticated testing inside a client’s application',
  'Internal networks and anything not reachable from the internet',
  'Scanning a domain nobody has proved they control',
];

export default function AgenciesPage() {
  return (
    <div className="min-h-screen bg-canvas text-body">
      <Navbar />

      <section className="relative overflow-hidden border-b border-line">
        <div aria-hidden className="ss-light pointer-events-none absolute inset-x-0 top-0 h-[420px]" />
        <div className="relative mx-auto max-w-[880px] px-6 pb-14 pt-28 sm:pt-32">
          <p className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/[0.07] px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.14em] text-brandLight">
            For agencies
          </p>
          <h1 className="mt-6 max-w-[620px] text-balance text-[34px] font-semibold leading-[1.08] tracking-[-0.04em] text-heading sm:text-[42px]">
            You are accountable for websites you did not build.
          </h1>
          <p className="mt-5 max-w-[600px] text-[15.5px] leading-[1.7] text-body">
            One account covers every client domain you manage: what is exposed, which version is
            answering, and a report you can forward without rewriting it. Read-only, and only on
            domains where ownership has been proved.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href={BOOKING_HREF}
              {...(BOOKING_IS_EXTERNAL ? { target: '_blank', rel: 'noreferrer' } : {})}
              className="inline-flex h-11 items-center justify-center rounded-md bg-brand px-5 text-[13.5px] font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6]"
            >
              {BOOKING_LABEL}
            </a>
            <Link
              href="/sample-report"
              className="inline-flex h-11 items-center justify-center rounded-md border border-lineStrong px-5 text-[13.5px] font-semibold text-heading transition-colors hover:border-brand/50 hover:text-brandLight"
            >
              Read a sample report
            </Link>
          </div>
          <p className="mt-3 text-[11.5px] text-subtle">
            {BOOKING_NOTE} If the fit is wrong we say so in the first five minutes.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[880px] px-6 py-14">
        <section>
          <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-heading">
            The three conversations that keep coming back
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {PROBLEMS.map((p) => (
              <div key={p.q} className="rounded-[3px] border border-line bg-panel p-4">
                <p className="text-[13px] font-semibold leading-snug text-heading">{p.q}</p>
                <p className="mt-2 text-[12px] leading-relaxed text-muted">{p.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-12 grid gap-6 sm:grid-cols-2">
          <div>
            <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-heading">
              What the account does
            </h2>
            <ul className="mt-4 space-y-2 text-[13px] text-body">
              {INCLUDED.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <svg aria-hidden viewBox="0 0 12 12" className="mt-[5px] h-2.5 w-2.5 shrink-0 text-brandLight" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M2 6.2l2.6 2.6L10 3" />
                  </svg>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-subtle">
              What it does not do
            </h2>
            <ul className="mt-4 space-y-2 text-[13px] text-subtle">
              {NOT_INCLUDED.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <svg aria-hidden viewBox="0 0 12 12" className="mt-[5px] h-2.5 w-2.5 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M3 3l6 6M9 3l-6 6" />
                  </svg>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 rounded-[3px] border border-line bg-panel px-3 py-2.5 text-[11.5px] leading-relaxed text-muted">
              Ownership is a hard gate. Before any packet is sent, a DNS TXT record has to prove the
              domain is yours — or the client adds the record themselves. We do not scan a domain
              because an agency asked us to.
            </p>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-heading">
            Two ways to buy
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col rounded-[3px] border border-line bg-panel p-5">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">Self-serve</span>
              <p className="mt-2 text-[1.9rem] font-semibold leading-none tracking-[-0.03em] text-heading">$499</p>
              <p className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">USD · one-time · 30 days</p>
              <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
                Professional: five seats, 20 scans an hour, top-50 ports, cloud scan and PDF export.
                You run it, you read it.
              </p>
              <div className="flex-1" />
              <Link
                href="/pricing"
                className="mt-5 block rounded-[3px] border border-lineStrong py-2 text-center text-[13px] font-semibold text-heading transition-colors hover:border-brand/50 hover:text-brandLight"
              >
                See the self-serve plans
              </Link>
            </div>

            <div className="relative flex flex-col overflow-hidden rounded-[3px] border border-lineStrong bg-panel p-5">
              <span aria-hidden className="absolute inset-x-0 top-0 h-[2px] bg-brand" />
              <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-brandLight">
                For five or more client domains
              </span>
              <p className="mt-2 text-[1.9rem] font-semibold leading-none tracking-[-0.03em] text-heading">$1,999</p>
              <p className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">USD · invoiced · 30 days</p>
              <p className="mt-1 text-[11.5px] text-muted">
                Or $1,499 a month on a rolling retainer — see{' '}
                <Link href="/pricing" className="text-brandLight underline underline-offset-2">
                  pricing
                </Link>
                .
              </p>
              <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
                Managed: up to 50 domains per scan, every finding triaged by a person, a written
                report you can put your logo next to, and a re-scan after the client fixes it.
              </p>
              <div className="flex-1" />
              <a
                href={BOOKING_HREF}
                {...(BOOKING_IS_EXTERNAL ? { target: '_blank', rel: 'noreferrer' } : {})}
                className="mt-5 block rounded-[3px] bg-brand py-2 text-center text-[13px] font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6]"
              >
                {BOOKING_LABEL}
              </a>
            </div>
          </div>
          <p className="mt-4 text-[11.5px] leading-relaxed text-subtle">
            Agencies with more than fifty domains, or that need the report under their own brand,
            should take the call instead of the checkout — that is a conversation, not a button.
          </p>
        </section>

        <section className="mt-12 rounded-[3px] border border-line bg-panel p-5">
          <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-heading">
            How a client engagement usually runs
          </h2>
          <ol className="mt-4 grid gap-4 sm:grid-cols-3">
            {[
              ['1. Baseline', 'Scan every domain in the retainer once. Keep the report as the “before” picture.'],
              ['2. Hand over', 'Send the shareable link. The client sees findings and evidence, not an account.'],
              ['3. Re-check', 'Scan again after the fix and diff the two runs: what closed, what is new.'],
            ].map(([t, d]) => (
              <li key={t} className="border-l border-line pl-4">
                <p className="text-[12.5px] font-semibold text-heading">{t}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">{d}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <MarketingFooter />
    </div>
  );
}
