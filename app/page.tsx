'use client';
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import SchemaOrg from '@/components/SchemaOrg';
import FAQSchema from '@/components/FAQSchema';
import DemoResult from '@/components/DemoResult';
import ReportPreview from '@/components/landing/ReportPreview';
import ProductPanel from '@/components/landing/ProductPanel';
import EvidencePanel from '@/components/landing/EvidencePanel';
import MarketingFooter from '@/components/landing/MarketingFooter';

const FAQS = [
  {
    q: 'What does an external attack surface scan cover?',
    a: 'It starts from a single domain and works outward: subdomains from certificate transparency logs and DNS, the services listening on each host, the software and version behind each service, the CVEs that affect those versions, and any cloud storage or admin interface left reachable. Everything is derived from the internet side — the same view an attacker has.',
  },
  {
    q: 'How are subdomains discovered?',
    a: 'Certificate transparency logs provide the passive half. The active half is a DNS dictionary of 2,292 hostname entries, resolved with bounded concurrency. Before either runs, a random label is resolved to detect wildcard DNS — if the catch-all answers, dictionary hits cannot be distinguished from the wildcard, so only the apex is kept instead of inventing hundreds of hostnames. Every name from the CT feed is validated on a label boundary, because a plain suffix test would accept m.testexample.com as part of example.com.',
  },
  {
    q: 'Which ports are scanned?',
    a: 'The engine carries 407 TCP ports covering web, database, remote access, mail, container and orchestration services. Plan limits decide how many are probed per asset: 10 on Free, 20 on Starter, 50 on Professional, 100 on Enterprise. Every open port is followed by a banner grab and a service fingerprint.',
  },
  {
    q: 'How do you avoid false CVE matches?',
    a: 'A CVE is only reported when the version we actually detected falls inside the affected range for that record, and we hold 456 CVE records checked against MITRE. If a service exposes no version, no CVE is reported — a bare product name is not evidence of a vulnerable build.',
  },
  {
    q: 'What is different about the free demo?',
    a: 'The demo runs the same detection logic over HTTP(S) only, using the first 800 dictionary entries so it can finish inside a normal page request. It reports headers, certificates, exposed panels and cloud buckets. The full scan in the dashboard adds TCP port sweeping, CVE mapping and active probes.',
  },
];

const METHOD = [
  {
    step: '1',
    name: 'Discovery',
    runs: 'Certificate transparency (crt.sh) plus a 2,292-entry DNS dictionary.',
    proof: 'Wildcard DNS is probed first with a random label. Every CT name is parsed and matched on a label boundary, so an email address or an unrelated domain in the feed is discarded.',
  },
  {
    step: '2',
    name: 'Fingerprint',
    runs: 'TCP connect across 407 ports, HTTP banner, TLS handshake.',
    proof: 'The service name, version, TLS protocol and cipher come from the response itself. Nothing is inferred from a page title.',
  },
  {
    step: '3',
    name: 'Vulnerability mapping',
    runs: 'Detected version compared against 456 CVE records.',
    proof: 'A CVE is matched only when the version sits inside the affected range, and the finding names the component and version it applies to.',
  },
  {
    step: '4',
    name: 'Evidence gate',
    runs: 'Every finding carries a confidence level and its observation.',
    proof: 'When the observation is missing the finding is removed, not softened. A host that never answered produces an INCONCLUSIVE scan, never a clean one.',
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
      { name: 'CVE matching', how: '456 records checked against MITRE; version must fall in range' },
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
  { v: '407', l: 'TCP ports in the engine' },
  { v: '2,292', l: 'DNS dictionary entries' },
  { v: '456', l: 'CVE records vs MITRE' },
  { v: '0', l: 'CVEs without a version' },
];

const DELIVERABLES = [
  {
    name: 'Scan report',
    body: 'Every asset, port, service, version and finding in one PDF — each row carrying the observation behind it.',
  },
  {
    name: 'Change report',
    body: 'What appeared and what was closed since the previous run, so a fixed issue stays fixed.',
  },
  {
    name: 'Asset inventory',
    body: 'Names, addresses, certificates and exposed services — the list your own records usually miss.',
  },
  {
    name: 'Walkthrough',
    body: 'A call over the findings, in the order they should be fixed, when the report needs explaining.',
  },
];

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-brandLight">
      <span aria-hidden className="h-1.5 w-1.5 bg-brand" />
      {children}
    </p>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mt-3 font-serif text-[1.9rem] font-normal leading-[1.16] tracking-[-0.015em] text-heading sm:text-[2.2rem]">
      {children}
    </h2>
  );
}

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

      {/* ─── HERO ─────────────────────────────────────────────── */}
      <section className="relative overflow-hidden px-6 pb-20 pt-28 sm:pt-36">
        <div aria-hidden className="pointer-events-none absolute inset-0 ss-glow" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[620px] ss-grid [mask-image:linear-gradient(to_bottom,black,transparent)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute right-[-140px] top-16 hidden h-[520px] w-[520px] rounded-full bg-brand/20 blur-[140px] lg:block"
        />
        <div className="relative mx-auto grid max-w-[1120px] items-start gap-12 lg:grid-cols-[minmax(0,1fr)_404px] lg:gap-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-lineStrong bg-panelAlt/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-brandLight">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand" />
              External attack surface management
            </p>

            <h1 className="mt-5 max-w-[19ch] font-serif text-[2.6rem] font-normal leading-[1.05] tracking-[-0.025em] text-heading sm:max-w-[22ch] sm:text-[3.35rem]">
              Find what you have exposed, before someone else does.
            </h1>

            <p className="mt-5 max-w-[34rem] text-[16.5px] leading-[1.7] text-body">
              ShadowSurface enumerates your subdomains, fingerprints every open service and maps CVEs
              to the exact version it detected. Every finding in the report is backed by the request
              and response that produced it.
            </p>

            <div className="mt-8 max-w-[30rem]">
              <label htmlFor="scan-target" className="mb-2 block text-[13px] font-medium text-heading">
                Domain
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="scan-target"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  placeholder="yourcompany.com"
                  autoComplete="off"
                  spellCheck={false}
                  className="flex-1 rounded-[4px] border border-lineStrong bg-panel px-3.5 py-3 font-mono text-[14px] text-heading placeholder:text-subtle focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                  onKeyDown={(e) => e.key === 'Enter' && runDemo()}
                />
                <button
                  onClick={runDemo}
                  disabled={loading}
                  className="rounded-[4px] bg-brand px-5 py-3 text-[14px] font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? 'Scanning…' : 'Run scan'}
                </button>
              </div>
              <p className="mt-2.5 text-[13px] leading-relaxed text-muted">
                Three free scans per 30 minutes. The demo covers HTTP(S) and the first 800 dictionary
                entries — no account needed.
              </p>
              {error && <p className="mt-3 text-[14px] text-danger">{error}</p>}
              {result && <DemoResult result={result} />}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-[14px]">
              <Link
                href="/register"
                className="font-medium text-brandLight underline decoration-brandLight/30 underline-offset-4 transition-colors hover:decoration-brandLight"
              >
                Create an account
              </Link>
              <Link href="/pricing" className="text-muted transition-colors hover:text-heading">
                Plans and limits
              </Link>
            </div>

            {/* The scan is passive by design; saying so here answers the first question a
                security lead asks before pointing us at production. */}
            <ul className="mt-9 max-w-[30rem] space-y-2.5 border-t border-line pt-6">
              {[
                'Nothing to install — the scan starts from the internet side',
                'Read-only probes: no exploitation, no payloads, no writes',
                'Every finding keeps the request and response behind it',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[13.5px] leading-[1.5] text-muted">
                  <svg
                    aria-hidden
                    viewBox="0 0 16 16"
                    className="mt-[3px] h-3.5 w-3.5 shrink-0 text-brand"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  >
                    <path d="M3 8.5 6.2 11.7 13 4.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="w-full">
            <div className="mb-2.5 flex items-center justify-between text-[11px] uppercase tracking-[0.1em] text-subtle">
              <span>Sample report</span>
              <span className="font-mono normal-case tracking-normal">run 04</span>
            </div>
            <ReportPreview />
            <div className="mt-4 flex items-center gap-2 text-[12px] text-subtle">
              <span className="h-1.5 w-1.5 rounded-full bg-brand" />
              Sample data — the report layout is the production one
            </div>
          </div>
        </div>
      </section>

      {/* ─── CAPABILITY NUMBERS ───────────────────────────────── */}
      <section className="border-y border-line bg-panelAlt">
        <dl className="mx-auto grid max-w-[1120px] grid-cols-2 gap-px bg-line sm:grid-cols-4">
          {SPECS.map((s) => (
            <div key={s.l} className="bg-panelAlt px-6 py-7">
              <dt className="font-serif text-[2.1rem] leading-none tabular-nums text-heading">{s.v}</dt>
              <dd className="mt-2.5 font-mono text-[11px] uppercase leading-snug tracking-[0.07em] text-subtle">{s.l}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ─── PATH: SCAN → REPORT ──────────────────────────────── */}
      <section className="px-6 py-16 sm:py-20">
        <div className="mx-auto max-w-[1120px]">
          <div className="max-w-[36rem]">
            <SectionLabel>The product</SectionLabel>
            <SectionTitle>One scan, one workspace, one report</SectionTitle>
            <p className="mt-4 text-[16px] leading-[1.7] text-body">
              The dashboard shows what the scan found; the report is what you hand to someone else.
              Both are generated from the same evidence store.
            </p>
          </div>

          <div className="mt-9">
            <div className="mb-2.5 flex items-center justify-between text-[12px] text-muted">
              <span>Workspace</span>
              <span className="hidden sm:inline">Every row opens its request and response</span>
            </div>
            <ProductPanel />
          </div>

          <div className="mt-6 grid gap-px overflow-hidden rounded-[4px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {DELIVERABLES.map((d) => (
              <div key={d.name} className="bg-panel px-5 py-5">
                <h3 className="text-[13.5px] font-semibold text-heading">{d.name}</h3>
                <p className="mt-1.5 text-[13px] leading-[1.6] text-muted">{d.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── EVIDENCE ─────────────────────────────────────────── */}
      <section className="border-t border-line px-6 py-16 sm:py-20">
        <div className="mx-auto grid max-w-[1120px] gap-10 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-14">
          <div>
            <SectionLabel>Evidence</SectionLabel>
            <SectionTitle>Every finding carries its proof</SectionTitle>
            <p className="mt-4 text-[15.5px] leading-[1.7] text-body">
              A finding is not a pattern that fired. It is a response we received, compared against a
              control request, with the part that proves it marked.
            </p>
            <ul className="mt-6 space-y-2.5">
              {[
                'Request and response stored with the finding',
                'Control request compared before a finding is kept',
                'Confidence level recorded on every row',
              ].map((l) => (
                <li key={l} className="flex gap-2.5 text-[14px] leading-[1.6] text-body">
                  <span aria-hidden className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-brand" />
                  {l}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <EvidencePanel />
          </div>
        </div>
      </section>

      {/* ─── METHOD ───────────────────────────────────────────── */}
      <section id="method" className="border-t border-line bg-panelAlt px-6 py-16 sm:py-20">
        <div className="mx-auto max-w-[1120px]">
          <div className="max-w-[36rem]">
            <SectionLabel>Method</SectionLabel>
            <SectionTitle>How a scan runs</SectionTitle>
            <p className="mt-4 text-[16px] leading-[1.7] text-body">
              Four stages. Each produces the evidence the next depends on, and nothing leaves the last
              stage without it.
            </p>
          </div>

          <ol className="mt-9 grid gap-x-12 gap-y-8 sm:grid-cols-2">
            {METHOD.map((m) => (
              <li key={m.step} className="border-t border-lineStrong pt-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] border border-brand/40 bg-brand/10 font-mono text-[11px] leading-none text-brandLight">
                    {m.step}
                  </span>
                  <h3 className="text-[16px] font-semibold text-heading">{m.name}</h3>
                </div>
                <p className="mt-2 text-[14.5px] leading-[1.65] text-body">{m.runs}</p>
                <p className="mt-2 text-[13.5px] leading-[1.65] text-muted">{m.proof}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ─── COVERAGE ─────────────────────────────────────────── */}
      <section id="coverage" className="px-6 py-16 sm:py-20">
        <div className="mx-auto max-w-[1120px]">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div className="max-w-[34rem]">
              <SectionLabel>Coverage</SectionLabel>
              <SectionTitle>What gets checked</SectionTitle>
            </div>
            <Link
              href="/features"
              className="shrink-0 text-[14px] font-medium text-brandLight underline decoration-brandLight/30 underline-offset-4 hover:decoration-brandLight"
            >
              Full feature list
            </Link>
          </div>

          <div className="mt-8">
            <div className="flex flex-wrap gap-1.5">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  aria-selected={tab === t.id}
                  className={`rounded-[4px] px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                    tab === t.id
                      ? 'bg-brand text-white'
                      : 'border border-line bg-panelAlt text-body hover:border-lineStrong hover:text-heading'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="mt-5 rounded-[4px] border border-line bg-panel p-6">
              <p className="text-[15px] font-medium text-heading">{activeTab.blurb}</p>
              <dl className="mt-4 border-t border-line">
                {activeTab.items.map((i) => (
                  <div
                    key={i.name}
                    className="grid gap-x-6 gap-y-1 border-b border-line py-3.5 last:border-b-0 sm:grid-cols-[220px_1fr]"
                  >
                    <dt className="text-[14px] font-medium text-heading">{i.name}</dt>
                    <dd className="text-[13.5px] leading-[1.6] text-muted">{i.how}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* ─── RESTRAINT (inset band) ───────────────────────────── */}
      <section className="border-y border-line bg-panelAlt px-6 py-16 sm:py-20">
        <div className="mx-auto max-w-[1120px]">
          <div className="grid gap-10 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-14">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-brandLight">
                <span aria-hidden className="h-1.5 w-1.5 bg-brand" />
                Restraint
              </p>
              <h2 className="mt-3 font-serif text-[1.9rem] font-normal leading-[1.16] tracking-[-0.015em] text-heading sm:text-[2.1rem]">
                What we stopped reporting
              </h2>
              <p className="mt-4 text-[15px] leading-[1.7] text-body">
                A scanner is only useful if its findings survive scrutiny. Each row below is a class of
                false positive this engine used to produce, and the rule that replaced it.
              </p>
            </div>

            <div>
              <ul>
                {LEDGER.map((l) => (
                  <li
                    key={l.now}
                    className="grid gap-x-8 gap-y-1.5 border-t border-line py-4 last:border-b last:border-line sm:grid-cols-2"
                  >
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-sev-critical">
                        Was reported
                      </p>
                      <p className="mt-1.5 text-[13px] leading-[1.55] text-subtle line-through decoration-sev-critical/60">
                        {l.was}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-sev-low">
                        Now
                      </p>
                      <p className="mt-1.5 text-[13.5px] leading-[1.55] text-heading">{l.now}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ─── FAQ ──────────────────────────────────────────────── */}
      <section className="px-6 py-16 sm:py-20">
        <div className="mx-auto grid max-w-[1120px] gap-10 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-14">
          <div>
            <SectionLabel>Questions</SectionLabel>
            <SectionTitle>Technical FAQ</SectionTitle>
            <p className="mt-4 text-[14.5px] leading-[1.65] text-muted">
              The answers are the same rules the engine runs on.
            </p>
            <Link
              href="/contact"
              className="mt-5 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-brandLight underline decoration-brandLight/30 underline-offset-4 transition-colors hover:decoration-brandLight"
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
                  <span className="text-[15.5px] font-medium text-heading">{faq.q}</span>
                  <span className="shrink-0 pt-0.5 text-[18px] leading-none text-subtle">
                    {openFaq === i ? '−' : '+'}
                  </span>
                </button>
                {openFaq === i && (
                  <div className="max-w-[46rem] pb-5 pr-8 text-[14.5px] leading-[1.7] text-body">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <FAQSchema faqs={FAQS.map((f) => ({ q: f.q, a: f.a }))} />

      {/* ─── CTA ──────────────────────────────────────────────── */}
      <section className="px-6 pb-16">
        <div className="relative mx-auto max-w-[1120px] overflow-hidden rounded-[6px] border border-lineStrong bg-panel px-8 py-10 sm:px-12 sm:py-14">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 ss-grid opacity-70 [mask-image:radial-gradient(75%_100%_at_50%_0%,black,transparent)]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 -top-28 h-[340px] w-[340px] rounded-full bg-brand/25 blur-[100px]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-brand to-transparent"
          />
          <div className="relative flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-[32rem]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brandLight">
                Start here
              </p>
              <h2 className="mt-3 font-serif text-[1.9rem] font-normal leading-[1.15] tracking-[-0.018em] text-heading sm:text-[2.2rem]">
                Run the first scan on your own domain.
              </h2>
              <p className="mt-3 text-[14.5px] leading-[1.6] text-muted">
                Free plan covers subdomain discovery and the top 10 ports. No card required.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link
                href="/register"
                className="rounded-[4px] bg-brand px-5 py-2.5 text-[14px] font-semibold text-white transition hover:brightness-110"
              >
                Create account
              </Link>
              <Link
                href="/pricing"
                className="rounded-[4px] border border-lineStrong px-5 py-2.5 text-[14px] font-medium text-heading transition-colors hover:border-brandLight/60"
              >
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
