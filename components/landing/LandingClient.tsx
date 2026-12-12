'use client';
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import SchemaOrg from '@/components/SchemaOrg';
import FAQSchema from '@/components/FAQSchema';
import DemoResult from '@/components/DemoResult';
import EvidencePanel from '@/components/landing/EvidencePanel';
import SurfaceMap from '@/components/landing/SurfaceMap';
import MarketingFooter from '@/components/landing/MarketingFooter';

const FAQS = [
  {
    q: 'What does a scan actually cover?',
    a: 'It starts from a domain you have proven you own and works outward: subdomains from certificate transparency logs and DNS, the services listening on each host, the software and version behind each service, the CVEs that affect those versions, and any cloud storage or admin interface left reachable. Everything is derived from the internet side only — the same view any outside observer already has. Nothing is exploited, no credentials are tested, and no data is read.',
  },
  {
    q: 'How are subdomains discovered?',
    a: 'Certificate transparency logs provide the passive half. The active half is a DNS dictionary of 2,292 hostname entries, resolved with bounded concurrency. Before either runs, a random label is resolved to detect wildcard DNS — if the catch-all answers, dictionary hits cannot be distinguished from the wildcard, so only the apex is kept instead of inventing hundreds of hostnames. Every name from the CT feed is validated on a label boundary, because a plain suffix test would accept m.yourcompany.com as part of yourcompany.com.',
  },
  {
    q: 'Which ports are scanned?',
    a: 'The engine carries 407 TCP ports covering web, database, remote access, mail, container and orchestration services. Plan limits decide how many are probed per asset: 10 on Free, 20 on Starter, 50 on Professional, 100 on Enterprise. Every open port is followed by a banner grab and a service fingerprint.',
  },
  {
    q: 'How do you avoid false CVE matches?',
    a: 'A CVE is only reported when the version we actually detected falls inside the affected range for that record, and the library holds 456 CVE records for selected common server software, each checked against MITRE. If a service exposes no version, no CVE is reported — a bare product name is not evidence of a vulnerable build.',
  },
  {
    q: 'What is different about the free demo?',
    a: 'The demo runs the same detection logic over HTTP(S) only, using the first 800 dictionary entries so it can finish inside a normal page request. It reports headers, certificates, exposed panels and cloud buckets. The full scan in the dashboard adds TCP port sweeping, CVE mapping and active probes.',
  },
];

const TABS = [
  {
    id: 'discovery',
    label: 'Discovery',
    blurb: 'From one domain to the full list of names that actually exist.',
    items: [
      { name: 'Certificate transparency', how: 'crt.sh feed, every name label-validated before use' },
      { name: 'DNS dictionary', how: '2,292 entries, 10 workers, 3s per lookup, 45s cap' },
      { name: 'Wildcard detection', how: 'random label probed first; catch-all discards dictionary hits' },
      { name: 'Record set', how: 'A, MX, TXT, NS, SOA, CNAME, CAA, DNSKEY' },
    ],
  },
  {
    id: 'service',
    label: 'Service',
    blurb: 'What is listening on each host, and what exactly answers.',
    items: [
      { name: 'Port sweep', how: '407 TCP ports in the engine; 10 / 20 / 50 / 100 per plan' },
      { name: 'Banner', how: 'HTTP request per open port; Server and X-Powered-By parsed' },
      { name: 'TLS', how: 'certificate, protocol and cipher read from the socket that served the response' },
      { name: 'WAF / CDN', how: 'provider headers only (CF-RAY, X-Amz-Cf-Id, X-Sucuri-ID)' },
    ],
  },
  {
    id: 'vuln',
    label: 'Vulnerability',
    blurb: 'Version-accurate mapping, with the affected range written into the record.',
    items: [
      { name: 'CVE matching', how: '456 records for common server software; version must fall in range' },
      { name: 'No-version guard', how: 'a product name without a version produces no CVE' },
      { name: 'Context', how: 'CVSS, CWE and public exploit availability per record' },
      { name: 'Active probes', how: 'injection, traversal, redirect, CORS — baseline compared' },
    ],
  },
  {
    id: 'cloud',
    label: 'Cloud',
    blurb: 'Bucket names derived from the domain, then actually read.',
    items: [
      { name: 'Object storage', how: 'S3, GCS, Azure Blob, Firebase, Spaces' },
      { name: 'Verification', how: 'a bucket counts only when its listing can be read' },
      { name: 'Access denied', how: '403 is private, not exposed — reported as nothing' },
      { name: 'Cloud findings', how: 'public read/write, missing encryption, object counts' },
    ],
  },
  {
    id: 'hygiene',
    label: 'Hygiene',
    blurb: 'Cheap to fix, expensive to ignore.',
    items: [
      { name: 'Headers', how: 'CSP, HSTS, XFO, XCTO, Referrer, Permissions — one finding per host' },
      { name: 'Email auth', how: 'SPF from apex TXT, DMARC from _dmarc, DNSSEC from DNSKEY' },
      { name: 'Exposed interfaces', how: 'admin paths, autoindex signatures, fetched sensitive files' },
      { name: 'Cookies', how: 'HttpOnly, Secure, SameSite per cookie' },
    ],
  },
];

const METHOD = [
  {
    step: '01',
    name: 'Discovery',
    runs: 'Certificate transparency plus a 2,292-entry DNS dictionary.',
    proof: 'Wildcard DNS is probed with a random label first; a catch-all discards dictionary hits instead of inventing hosts.',
  },
  {
    step: '02',
    name: 'Fingerprint',
    runs: 'TCP connect across 407 ports, HTTP banner, TLS handshake.',
    proof: 'Service, version and cipher come from the response itself — nothing is inferred from a page title.',
  },
  {
    step: '03',
    name: 'Mapping',
    runs: 'Detected versions compared against 456 CVE records.',
    proof: 'A CVE is kept only when the version sits inside the affected range, and the record names the component it applies to.',
  },
  {
    step: '04',
    name: 'Proof',
    runs: 'Each candidate is re-requested against a control.',
    proof: 'A finding without a differential response is dropped before it reaches the report.',
  },
];

const LEDGER = [
  {
    was: 'Any page containing the string ".env" reported as critical exposure',
    now: 'Credentials are reported only when real key formats or non-placeholder KEY=value pairs are present.',
  },
  {
    was: 'WAF detected from page text — "Wix", "Imperva", "F5" on sites that ran none',
    now: 'Only response headers issued by the provider count as evidence.',
  },
  {
    was: 'A CVE for every product name, whether or not a version was exposed',
    now: 'No version means no CVE. A name is not a vulnerable build.',
  },
  {
    was: '"8 security headers missing" on hosts that returned no headers at all',
    now: 'A header finding cannot outlive the header map that produced it.',
  },
  {
    was: 'DMARC reported missing on every domain, including ones enforcing quarantine',
    now: '_dmarc.<domain> is queried and the policy value is recorded.',
  },
  {
    was: 'example.com produced 36 web vulnerabilities',
    now: 'The same host produces 0 — every one was a pattern match with no observation behind it.',
  },
];

const SPECS = [
  { v: '407', l: 'TCP ports swept' },
  { v: '2,292', l: 'DNS names tested' },
  { v: '456', l: 'CVEs matched to version ranges' },
  { v: '0', l: 'CVEs allowed without a version' },
];

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-brandLight">
      <span aria-hidden className="h-[6px] w-[6px] rounded-[1px] bg-brand" />
      {children}
    </p>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mt-4 max-w-[22ch] text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] text-heading sm:text-[36px]">
      {children}
    </h2>
  );
}

const PRIMARY =
  'inline-flex h-10 items-center justify-center rounded-md bg-brand px-4 text-[13.5px] font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6]';
const SECONDARY =
  'inline-flex h-10 items-center justify-center rounded-md border border-lineStrong px-4 text-[13.5px] font-medium text-heading transition-colors hover:border-brand/50 hover:bg-brand/5';

export default function LandingPage() {
  const [target, setTarget] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [tab, setTab] = useState(TABS[0].id);
  const activeTab = TABS.find((t) => t.id === tab) || TABS[0];

  const runDemo = async () => {
    if (!target) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await fetch('/api/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Scan failed');
        setLoading(false);
        return;
      }
      setResult(data.result);
      setLoading(false);
    } catch {
      setError('Network error. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-body">
      <SchemaOrg />
      <Navbar />

      {/* ─── HERO ─────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-line">
        <div aria-hidden className="ss-light pointer-events-none absolute inset-x-0 top-0 h-[620px]" />
        <div className="relative mx-auto grid max-w-[1140px] items-center gap-14 px-6 pb-16 pt-28 sm:pt-32 lg:grid-cols-[minmax(0,1fr)_496px] lg:gap-12 lg:pb-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/[0.07] px-3 py-1 text-[11.5px] font-medium text-brandLight">
              <span aria-hidden className="relative flex h-1.5 w-1.5">
                <span className="absolute inset-0 animate-ping rounded-full bg-brand/60 motion-reduce:animate-none" />
                <span className="relative h-1.5 w-1.5 rounded-full bg-brand" />
              </span>
              External exposure visibility
            </p>

            <h1 className="mt-6 max-w-[560px] text-balance text-[38px] font-semibold leading-[1.05] tracking-[-0.04em] text-heading sm:text-[46px] lg:text-[50px]">
              See everything you have exposed to the internet.
            </h1>

            <p className="mt-6 max-w-[520px] text-[15.5px] leading-[1.7] text-body sm:text-[16.5px]">
              ShadowSurface resolves every name under a domain you own, fingerprints the service
              behind each one and matches CVEs to the exact version it found. Every finding keeps the
              request and response that produced it, so nothing has to be taken on trust.
            </p>

            {/* The line a buyer repeats to somebody else. It sits directly under the technical
                paragraph because that is the point where a non-engineer stops reading. */}
            <p className="mt-3 max-w-[520px] border-l-2 border-brand/50 pl-3 text-[14px] leading-[1.6] text-heading">
              A report you can forward to your client, with the evidence behind every finding.
            </p>

            <form
              className="mt-8 flex max-w-[500px] flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                runDemo();
              }}
            >
              <label htmlFor="scan-target" className="sr-only">
                Domain
              </label>
              <input
                id="scan-target"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="yourcompany.com"
                aria-describedby="scan-authorisation"
                autoComplete="off"
                spellCheck={false}
                className="h-11 flex-1 rounded-md border border-line bg-panel px-3.5 text-left font-mono text-[13.5px] text-heading placeholder:text-subtle focus:border-brand/60 focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-11 items-center justify-center rounded-md bg-brand px-5 text-[13.5px] font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? 'Scanning…' : 'Run free scan'}
              </button>
            </form>

            {/* Two things belong next to the box that takes a domain name: whose domain may be
                scanned, and how the paid product proves that before it scans anything. Saying it
                only in the Terms leaves the page looking like a scanner anyone can point at any
                host, which is both a real abuse risk and the first thing a payment provider asks
                about.

                The scan limit used to sit in its own paragraph directly below this one. Two
                stacked blocks of grey ran to eight lines on a 390px screen and pushed the
                sign-up links toward the fold, so the limit now rides along in the same block. */}
            <p id="scan-authorisation" className="mt-3 max-w-[500px] text-[12px] leading-relaxed text-subtle">
              Scan a domain you own or are authorised to test. Ownership is proven with a DNS TXT
              record before any scan runs — a domain that fails that check is never scanned. Read-only
              observation only: no exploitation, no credential testing, no access to anyone&apos;s data.
              Three scans per 30 minutes, no account needed.
            </p>
            {error && <p className="mt-3 text-[13px] text-danger">{error}</p>}

            {result && (
              <div className="mt-6">
                <DemoResult result={result} />
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-6 text-[13px]">
              <Link
                href="/register"
                className="font-medium text-heading underline decoration-brand/40 underline-offset-4 transition-colors hover:decoration-brand"
              >
                Create an account
              </Link>
              <Link href="/pricing" className="text-muted transition-colors hover:text-heading">
                Plans and limits
              </Link>
            </div>
          </div>

          <div className="lg:pl-2">
            <SurfaceMap />
            <p className="mt-3 text-[12px] leading-[1.6] text-subtle">
              One apex in, the hosts and services underneath it out — with the evidence for each.
            </p>
          </div>
        </div>
      </section>

      {/* ─── WHY IT MATTERS ───────────────────────────────────────── */}
      {/* The technical half of the pitch is above. This is the half a buyer repeats to their own
          boss, and it is deliberately three short claims rather than a feature list. */}
      <section className="border-b border-line px-6">
        <ul className="mx-auto flex max-w-[1140px] flex-col gap-2.5 py-4 text-[12.5px] leading-snug text-muted sm:flex-row sm:items-center sm:justify-between sm:gap-8">
          {[
            'Protects customer data by showing what is reachable before someone else finds it',
            'Takes the quarterly “are we exposed?” scramble off your team',
            'One known cost per period — no card stored, nothing charged without a new invoice',
          ].map((t) => (
            <li key={t} className="flex items-start gap-2">
              <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-brand" />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* ─── SPECS ────────────────────────────────────────────────── */}
      <section className="border-b border-line bg-panel/40">
        <dl className="mx-auto grid max-w-[1140px] grid-cols-2 divide-line px-6 sm:grid-cols-4 sm:divide-x">
          {SPECS.map((s) => (
            <div key={s.l} className="py-7 sm:px-8 sm:first:pl-0 sm:last:pr-0">
              <dt className="tnum text-[26px] font-semibold leading-none tracking-[-0.02em] text-heading">{s.v}</dt>
              <dd className="mt-2.5 text-[12px] leading-snug text-muted">{s.l}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ─── EVIDENCE ─────────────────────────────────────────────── */}
      <section className="px-6 py-20 sm:py-28">
        <div className="mx-auto grid max-w-[1140px] gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:gap-16">
          <div>
            <Eyebrow>Evidence</Eyebrow>
            <SectionTitle>A finding is an observation, not a pattern that fired.</SectionTitle>
            <p className="mt-5 max-w-[30rem] text-[15px] leading-[1.7] text-body">
              Scanners are easy to make noisy. This one is built the other way around: every
              candidate is compared against a control request, and anything without a difference is
              dropped before you see it.
            </p>
            <ul className="mt-7 max-w-[30rem] divide-y divide-line border-y border-line">
              {[
                'Request and response stored with the finding',
                'Control request compared before a finding is kept',
                'Confidence level recorded on every row',
                'Severity derived from the evidence, not the template',
              ].map((l) => (
                <li key={l} className="flex items-start gap-3 py-3 text-[13.5px] leading-[1.55] text-body">
                  <svg
                    viewBox="0 0 16 16"
                    aria-hidden
                    className="mt-[3px] h-3.5 w-3.5 shrink-0 text-brand"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <path d="M3 8.5 6.2 11.7 13 4.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {l}
                </li>
              ))}
            </ul>
          </div>
          <EvidencePanel />
        </div>
      </section>

      {/* ─── METHOD ───────────────────────────────────────────────── */}
      <section id="method" className="border-t border-line px-6 py-20 sm:py-28">
        <div className="mx-auto max-w-[1140px]">
          <div className="max-w-[620px]">
            <Eyebrow>Method</Eyebrow>
            <SectionTitle>Four stages, one evidence chain.</SectionTitle>
            <p className="mt-5 text-[15px] leading-[1.7] text-body">
              Each stage produces the input the next one depends on, and nothing leaves the last
              stage without the response that proves it.
            </p>
          </div>

          <ol className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {METHOD.map((m) => (
              <li key={m.step} className="border-t border-lineStrong pt-5">
                <span className="flex h-7 w-7 items-center justify-center rounded-md border border-brand/30 bg-brand/10 font-mono text-[11px] leading-none text-brandLight">
                  {m.step}
                </span>
                <h3 className="mt-3.5 text-[15px] font-semibold tracking-[-0.01em] text-heading">{m.name}</h3>
                <p className="mt-2 text-[13px] leading-[1.6] text-body">{m.runs}</p>
                <p className="mt-2 text-[12.5px] leading-[1.6] text-subtle">{m.proof}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ─── RESTRAINT ────────────────────────────────────────────── */}
      <section className="border-t border-line bg-panel/40 px-6 py-20 sm:py-28">
        <div className="mx-auto max-w-[1140px]">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div className="max-w-[560px]">
              <Eyebrow>Restraint</Eyebrow>
              <SectionTitle>The hard part is what we stopped reporting.</SectionTitle>
            </div>
            <p className="max-w-[330px] text-[13px] leading-[1.6] text-muted">
              Every row is a class of false positive this engine used to produce, and the rule that
              replaced it.
            </p>
          </div>

          <div className="mt-10 overflow-hidden rounded-lg border border-line bg-canvas">
            <div className="hidden grid-cols-2 border-b border-line bg-panelAlt sm:grid">
              <p className="px-5 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.1em] text-subtle">Was reported</p>
              <p className="border-l border-line px-5 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.1em] text-brandLight">
                Now
              </p>
            </div>
            <ul className="divide-y divide-line">
              {LEDGER.map((l) => (
                <li key={l.now} className="grid gap-3 px-5 py-4 sm:grid-cols-2 sm:gap-0 sm:px-0 sm:py-0">
                  <p className="text-[13px] leading-[1.6] text-subtle sm:px-5 sm:py-4">{l.was}</p>
                  <p className="text-[13px] leading-[1.6] text-body sm:border-l sm:border-line sm:px-5 sm:py-4">
                    {l.now}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ─── COVERAGE ─────────────────────────────────────────────── */}
      <section id="coverage" className="border-t border-line px-6 py-20 sm:py-28">
        <div className="mx-auto max-w-[1140px]">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <Eyebrow>Coverage</Eyebrow>
              <SectionTitle>What gets checked.</SectionTitle>
            </div>
            <Link
              href="/features"
              className="text-[13px] font-medium text-heading underline decoration-lineStrong underline-offset-4 hover:decoration-brand"
            >
              Full feature list
            </Link>
          </div>

          <div className="mt-10 grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
            <div
              className="inline-flex w-full flex-wrap gap-1 rounded-lg border border-line bg-panel p-1 lg:flex-col lg:self-start"
              role="tablist"
              aria-label="Coverage areas"
            >
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  role="tab"
                  aria-selected={tab === t.id}
                  className={`rounded-[5px] px-3 py-2 text-left text-[12.5px] font-medium transition-colors ${
                    tab === t.id
                      ? 'bg-brand/10 text-brandLight ring-1 ring-brand/30'
                      : 'text-muted hover:text-heading'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div>
              <p className="text-[14px] text-heading">{activeTab.blurb}</p>
              <dl className="mt-4 border-t border-line">
                {activeTab.items.map((i) => (
                  <div
                    key={i.name}
                    className="grid gap-1 border-b border-line py-3.5 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-6"
                  >
                    <dt className="text-[13.5px] font-medium text-heading">{i.name}</dt>
                    <dd className="text-[13px] leading-[1.6] text-muted">{i.how}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* ─── FAQ ──────────────────────────────────────────────────── */}
      <section className="border-t border-line px-6 py-20 sm:py-28">
        <div className="mx-auto grid max-w-[1140px] gap-10 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-16">
          <div>
            <Eyebrow>Questions</Eyebrow>
            <SectionTitle>Technical FAQ</SectionTitle>
            <p className="mt-5 text-[13.5px] leading-[1.7] text-muted">
              The answers are the same rules the engine runs on.
            </p>
            <Link
              href="/contact"
              className="mt-5 inline-flex text-[13px] font-medium text-heading underline decoration-lineStrong underline-offset-4 hover:decoration-brand"
            >
              Ask about a specific finding
            </Link>
          </div>
          <div className="border-t border-line">
            {FAQS.map((faq, i) => (
              <div key={faq.q} className="border-b border-line">
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="flex w-full items-start justify-between gap-6 py-4 text-left"
                  aria-expanded={openFaq === i}
                >
                  <span className="text-[14.5px] font-medium text-heading">{faq.q}</span>
                  <span aria-hidden className="shrink-0 pt-0.5 text-[16px] leading-none text-subtle">
                    {openFaq === i ? '−' : '+'}
                  </span>
                </button>
                {openFaq === i && (
                  <div className="max-w-[46rem] pb-5 pr-8 text-[13.5px] leading-[1.7] text-body">{faq.a}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <FAQSchema faqs={FAQS.map((f) => ({ q: f.q, a: f.a }))} />

      {/* ─── CTA ──────────────────────────────────────────────────── */}
      <section className="px-6 pb-24">
        <div className="relative mx-auto max-w-[1140px] overflow-hidden rounded-xl border border-brand/20 bg-panel px-8 py-14 text-center sm:px-12">
          <div aria-hidden className="ss-light pointer-events-none absolute inset-0 opacity-80" />
          <div className="relative">
            <h2 className="mx-auto max-w-[20ch] text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] text-heading sm:text-[38px]">
              Run the first scan on your own domain.
            </h2>
            <p className="mx-auto mt-4 max-w-[440px] text-[14px] leading-[1.65] text-muted">
              Free plan covers subdomain discovery and the top 10 ports. No card, no agent to install.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
              <Link href="/register" className={PRIMARY}>
                Create account
              </Link>
              <Link href="/pricing" className={SECONDARY}>
                See pricing
              </Link>
            </div>
          </div>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
