/**
 * The report body, shared by the public share link and the sample page.
 *
 * Kept as one component on purpose: a sample report that only looks like the real thing is a
 * marketing mockup, and the first time a prospect compares the two it stops being trustworthy.
 * Both routes render this, so whatever the sample shows is what a customer actually receives.
 */
import Link from 'next/link';
import { LogoLockup } from '@/components/Logo';

export const SEV_ORDER = ['critical', 'high', 'medium', 'low', 'info'] as const;
export type Sev = (typeof SEV_ORDER)[number];

export const SEV_LABEL: Record<string, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  info: 'Info',
};

export const SEV_CLASS: Record<string, string> = {
  critical: 'r-chip--critical',
  high: 'r-chip--high',
  medium: 'r-chip--medium',
  low: 'r-chip--low',
  info: 'r-chip--info',
};

export type ReportFinding = {
  type?: string;
  severity?: string;
  description?: string;
  evidence?: string;
  host?: string;
  port?: number;
  /** How many responses showed the same weakness on the same host. */
  count?: number;
};

export type ReportService = {
  host: string;
  port: number;
  service?: string;
  technology?: string;
  tls?: string;
};

export type ReportData = {
  target: string;
  scannedAt: Date | string;
  riskText: string;
  findings: ReportFinding[];
  services: ReportService[];
  expiresAt?: Date | string | null;
  /** Shown as a banner. A sample must say so on the page itself, not just in the caption. */
  sample?: boolean;
  /** Engine scope notes (time budget reached, hosts skipped); a partial scan must say so. */
  limitations?: string[];
};

function fmt(value: Date | string) {
  const d = new Date(value);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Derives the risk label from the findings that are actually on the page. */
export function deriveRisk(findings: ReportFinding[], stored?: string | null): string {
  const has = (s: string) => findings.some((f) => f.severity === s);
  const derived = has('critical') ? 'CRITICAL' : has('high') ? 'HIGH' : has('medium') ? 'MEDIUM' : has('low') ? 'LOW' : 'INFO';
  const up = String(stored || '').toUpperCase();
  const label = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(up) ? up : derived;
  return label === 'CRITICAL'
    ? 'Critical'
    : label === 'HIGH'
      ? 'High'
      : label === 'MEDIUM'
        ? 'Medium'
        : label === 'LOW'
          ? 'Low'
          : 'Informational';
}

export function ReportView({ data }: { data: ReportData }) {
  const { target, findings, services, sample, expiresAt, limitations } = data;
  const scannedAt = fmt(data.scannedAt);

  const counts = SEV_ORDER.map((s) => ({ s, n: findings.filter((f) => f.severity === s).length })).filter((x) => x.n > 0);
  const hosts = new Set(services.map((s) => s.host)).size;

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
          {sample && (
            <div className="mb-5 flex flex-wrap items-center gap-2 rounded-md border border-brand/30 bg-brand/[0.07] px-3 py-2">
              <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-brandLight">
                Sample report
              </span>
              <span className="text-[11.5px] text-muted">
                {target} is a fictional domain. The layout and wording are what a real scan produces.
              </span>
            </div>
          )}

          <header className="border-b border-line pb-6">
            <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-brandLight">
              External exposure report
            </p>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-heading">{target}</h1>
                <p className="mt-1.5 text-[12.5px] text-muted">
                  Scanned {scannedAt} · external view only · no authentication attempted
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-subtle">Risk</p>
                <p className="mt-1 text-[15px] font-semibold text-heading">{data.riskText}</p>
              </div>
            </div>
          </header>

          <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { k: 'Hosts', v: hosts },
              { k: 'Open services', v: services.length },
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
                  <li key={i} className="r-find rounded-md border border-line bg-panel px-3 py-2.5">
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
                        <td className="text-heading">{a.host}</td>
                        <td>
                          <span className="r-endpoint">
                            {a.port}
                            {scheme ? ` ${scheme}` : ''}
                          </span>
                        </td>
                        <td>{a.service || '—'}</td>
                        <td>{a.technology || '—'}</td>
                        <td>{a.tls || '—'}</td>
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
            {limitations && limitations.length > 0 && (
              <ul className="mt-3 space-y-1 text-[12px] text-severityText">
                {limitations.map((note, i) => (
                  <li key={i}>• {note}</li>
                ))}
              </ul>
            )}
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
              Prepared by ShadowSurface · shadowsurface.app
              {expiresAt ? ` · this link expires ${fmt(expiresAt)}` : ''}
            </span>
            <span>External scan only. No exploitation performed.</span>
          </footer>
        </article>
      </div>
    </div>
  );
}
