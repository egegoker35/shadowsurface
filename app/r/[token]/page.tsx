/**
 * A report a prospect can actually open.
 *
 * This is the page that makes outreach work: without an account, someone who received a cold
 * email can read the scan of their own domain. Two rules follow from that:
 *
 *  1. It must never leak anything beyond the scan itself. No org name, no user, no other scans,
 *     no internal ids — a token grants access to exactly one report.
 *  2. It must be honest. The wording says what was observed and nothing more, because a public
 *     page claiming "critical vulnerability" is a liability, not marketing.
 *
 * Rendering is server-side from the database, so the token is never exchanged for a session and
 * there is no client fetch that could be replayed against another scan.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { looksLikeShareToken } from '@/lib/share';
import { LogoLockup } from '@/components/Logo';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// A shared report is private to whoever holds the link. Indexing it would publish a customer's
// infrastructure to search engines, so every page under /r is excluded at the tag level too.
export const metadata: Metadata = {
  title: 'Attack surface report · ShadowSurface',
  robots: { index: false, follow: false, nocache: true },
};

const SEV_ORDER = ['critical', 'high', 'medium', 'low', 'info'] as const;
type Sev = (typeof SEV_ORDER)[number];

const SEV_LABEL: Record<string, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  info: 'Info',
};

const SEV_CLASS: Record<string, string> = {
  critical: 'r-chip--critical',
  high: 'r-chip--high',
  medium: 'r-chip--medium',
  low: 'r-chip--low',
  info: 'r-chip--info',
};

type AnyFinding = {
  type?: string;
  severity?: string;
  description?: string;
  evidence?: string;
  host?: string;
  port?: number;
  /** How many responses showed the same weakness on the same host. */
  count?: number;
};

function normaliseSeverity(value: unknown): Sev {
  const s = String(value || '').toLowerCase();
  return (SEV_ORDER as readonly string[]).includes(s) ? (s as Sev) : 'info';
}

/** The engine writes findings in a few places; the public report reads all of them. */
function collectFindings(result: any, assets: any[]): AnyFinding[] {
  const out: AnyFinding[] = [];
  const push = (f: any, host?: string, port?: number) => {
    if (!f || typeof f !== 'object') return;

    // Session cookies are identifiers. The engine stores the raw Set-Cookie value as evidence,
    // which is fine inside the authenticated dashboard but not on a page handed to a third
    // party: the cookie name is the finding, its value is a secret.
    const isCookie = /cookie/i.test(String(f.type || ''));
    let description = f.description || f.title || f.message;
    let evidence = f.evidence ? String(f.evidence) : undefined;

    if (isCookie) {
      const cookieName = String(f.evidence || '').split('=')[0].trim().slice(0, 60);
      description = `Session cookie${cookieName ? ` (${cookieName})` : ''} set without the HttpOnly flag`;
      evidence = cookieName ? `${cookieName}=<redacted>` : undefined;
    }

    if (!description) return;
    out.push({
      type: f.type,
      severity: normaliseSeverity(f.severity),
      description: String(description).slice(0, 400),
      evidence: evidence ? evidence.slice(0, 300) : undefined,
      host: host || f.host,
      port: port ?? f.port,
    });
  };

  for (const f of Array.isArray(result?.findings) ? result.findings : []) push(f);

  for (const a of assets) {
    const host = a.subdomain || a.domain;
    for (const f of Array.isArray(a.findings) ? a.findings : []) push(f, host, a.port);
    for (const v of Array.isArray(a.webVulns) ? a.webVulns : []) {
      push(
        {
          severity: v.severity,
          description: v.title || v.type || 'Web vulnerability',
          evidence: v.evidence,
          type: v.type,
        },
        host,
        a.port
      );
    }
  }

  // One finding per distinct weakness+host: repeat scans and per-endpoint duplicates otherwise
  // fill the page with the same line over and over.
  // One line per distinct weakness on a host: the same cookie or header set is reported once,
  // with a count, instead of once per response that happened to carry it.
  const byKey = new Map<string, AnyFinding>();
  for (const f of out) {
    // Keyed on the observation, not the internal type: the same missing-header set arrives as
    // both `missing_header` and `missing_security_headers` depending on the probe that saw it.
    const key = `${f.severity}|${f.description}|${f.host || ''}`;
    const existing = byKey.get(key);
    if (existing) existing.count = (existing.count || 1) + 1;
    else byKey.set(key, { ...f, count: 1 });
  }
  const unique = [...byKey.values()];

  return unique.sort((a, b) => SEV_ORDER.indexOf(a.severity as Sev) - SEV_ORDER.indexOf(b.severity as Sev));
}

export default async function SharedReport({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!looksLikeShareToken(token)) notFound();

  const link = await prisma.shareLink.findUnique({
    where: { token },
    include: { scan: { include: { assets: true } } },
  });

  if (!link) notFound();
  if (link.revokedAt) notFound();
  if (link.expiresAt.getTime() < Date.now()) notFound();

  const scan = link.scan;
  if (scan.status !== 'completed') notFound();

  // Counting is best-effort: a failure here must not deny the reader the report.
  prisma.shareLink
    .update({ where: { id: link.id }, data: { views: { increment: 1 } } })
    .catch(() => {});

  const result = (scan.resultJson && typeof scan.resultJson === 'object' ? scan.resultJson : {}) as any;
  const assets: any[] = Array.isArray(result.assets) && result.assets.length ? result.assets : (scan.assets as any[]);
  const findings = collectFindings(result, assets);

  const counts = SEV_ORDER.map((s) => ({ s, n: findings.filter((f) => f.severity === s).length })).filter((x) => x.n > 0);
  // Risk follows the findings that are actually on the page. The stored label is used when it
  // exists, but an old scan without one must not claim "informational" over twelve mediums.
  const stored = String(result.riskLevel || result.overallRisk || '').toUpperCase();
  const has = (s: string) => findings.some((f) => f.severity === s);
  const derived = has('critical') ? 'CRITICAL' : has('high') ? 'HIGH' : has('medium') ? 'MEDIUM' : has('low') ? 'LOW' : 'INFO';
  const riskLabel = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(stored) ? stored : derived;
  const riskText =
    riskLabel === 'CRITICAL' ? 'Critical' : riskLabel === 'HIGH' ? 'High' : riskLabel === 'MEDIUM' ? 'Medium' : riskLabel === 'LOW' ? 'Low' : 'Informational';

  const scannedAt = new Date(scan.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const hosts = new Set(assets.map((a) => a.subdomain || a.domain)).size;
  const openPorts = assets.length;

  // Rows where a port actually answers, with the scheme a reader expects to see next to it.
  const services = assets
    .filter((a) => a.port)
    .sort((a, b) => (b.riskScore || 0) - (a.riskScore || 0))
    .slice(0, 40);

  return (
    <div className="report-doc min-h-screen bg-canvas text-body">
      <div className="no-print border-b border-line bg-canvas/90">
        <div className="mx-auto flex max-w-[880px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" aria-label="ShadowSurface home">
            <LogoLockup />
          </Link>
          <Link
            href="/"
            className="rounded-md bg-brand px-3.5 py-2 text-[12.5px] font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6]"
          >
            Scan your own domain
          </Link>
        </div>
      </div>

      <div className="mx-auto max-w-[880px] px-4 py-7 sm:px-6 sm:py-9">
        <article className="r-sheet px-6 py-7 sm:px-10 sm:py-10">
          <header className="border-b border-line pb-6">
            <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-brandLight">
              Attack surface report
            </p>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-heading">{scan.target}</h1>
                <p className="mt-1.5 text-[12.5px] text-muted">
                  Scanned {scannedAt} · external view only · no authentication attempted
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-subtle">Risk</p>
                <p className="mt-1 text-[15px] font-semibold text-heading">{riskText}</p>
              </div>
            </div>
          </header>

          <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { k: 'Hosts', v: hosts },
              { k: 'Open services', v: openPorts },
              { k: 'Findings', v: findings.length },
              { k: 'Critical + high', v: findings.filter((f) => f.severity === 'critical' || f.severity === 'high').length },
            ].map((m) => (
              <div key={m.k} className="rounded-md border border-line bg-panel px-3 py-2.5">
                <p className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-subtle">{m.k}</p>
                <p className="r-num mt-1 text-[20px] font-semibold text-heading">{m.v}</p>
              </div>
            ))}
          </section>

          {counts.length > 0 && (
            <section className="mt-5">
              <h2 className="r-section-title">Severity breakdown</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {counts.map((c) => (
                  <span key={c.s} className={`r-chip ${SEV_CLASS[c.s]}`}>
                    {SEV_LABEL[c.s]} · {c.n}
                  </span>
                ))}
              </div>
            </section>
          )}

          <section className="mt-7">
            <h2 className="r-section-title">Findings</h2>
            <p className="r-section-note">
              Each item below was observed in a response from the target. Nothing here is inferred from a
              version string alone, and nothing was verified by exploitation.
            </p>

            {findings.length === 0 ? (
              <p className="mt-3 rounded-md border border-line bg-panel px-3 py-2.5 text-[12.5px] text-muted">
                No findings on this run.
              </p>
            ) : (
              <ol className="mt-3 space-y-2">
                {findings.slice(0, 25).map((f, i) => (
                  <li key={i} className="rounded-md border border-line bg-panel px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`r-chip ${SEV_CLASS[f.severity || 'info']}`}>{SEV_LABEL[f.severity || 'info']}</span>
                      {f.host && (
                        <span className="r-endpoint">
                          {f.host}
                          {f.port ? `:${f.port}` : ''}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-body">
                      {f.description}
                      {(f.count || 1) > 1 && <span className="ml-1.5 font-mono text-[10.5px] text-subtle">×{f.count}</span>}
                    </p>
                    {f.evidence && (
                      <p className="mt-1 break-words font-mono text-[10.5px] leading-relaxed text-subtle">{f.evidence}</p>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {findings.length > 25 && (
              <p className="mt-2 text-[11.5px] text-subtle">
                Showing the 25 most severe of {findings.length}. The full report is available on request.
              </p>
            )}
          </section>

          <section className="mt-7 avoid-break">
            <h2 className="r-section-title">Services observed</h2>
            <div className="r-stack mt-2">
              <table className="r-table">
                <thead>
                  <tr>
                    <th>Host</th>
                    <th>Endpoint</th>
                    <th>Service</th>
                    <th>Technology</th>
                    <th>TLS</th>
                  </tr>
                </thead>
                <tbody>
                  {services.map((a, i) => {
                    const scheme = a.port === 443 || a.port === 8443 ? 'https' : a.port === 80 || a.port === 8080 ? 'http' : '';
                    return (
                      <tr key={i}>
                        <td className="text-heading">{a.subdomain || a.domain}</td>
                        <td>
                          <span className="r-endpoint">
                            {a.port}
                            {scheme ? ` ${scheme}` : ''}
                          </span>
                        </td>
                        <td>{a.service || '—'}</td>
                        <td>{a.technology || '—'}</td>
                        <td>{a.sslGrade || a.ssl || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-7 border-t border-line pt-5">
            <h2 className="r-section-title">What this report is</h2>
            <p className="r-section-note">
              An outside-in view of what your domain exposes to the internet: name resolution, TLS configuration,
              HTTP response headers, listening services and known-version matches. It is not a penetration test —
              no exploit was attempted, and no authenticated area was accessed.
            </p>
            <p className="mt-3 text-[12.5px] text-muted">
              Want the full report, or a scan of the domains this one did not cover?{' '}
              <Link href="/contact" className="text-brandLight underline underline-offset-2">
                Get in touch
              </Link>
              .
            </p>
          </section>

          <footer className="mt-7 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-[11px] text-subtle">
            <span>
              Prepared by ShadowSurface · shadowsurface.app · this link expires{' '}
              {new Date(link.expiresAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
            <span>External scan only. No exploitation performed.</span>
          </footer>
        </article>
      </div>
    </div>
  );
}
