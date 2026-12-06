'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { authFetch } from '@/lib/session';

type Tone = 'critical' | 'high' | 'medium' | 'low' | 'info' | 'brand';

const RISK: Record<string, { tone: Tone; label: string }> = {
  CRITICAL: { tone: 'critical', label: 'Critical' },
  HIGH: { tone: 'high', label: 'High' },
  MEDIUM: { tone: 'medium', label: 'Medium' },
  LOW: { tone: 'low', label: 'Low' },
  UNKNOWN: { tone: 'info', label: 'Not determined' },
  INCONCLUSIVE: { tone: 'info', label: 'Inconclusive' },
};

const SEVERITY_TONE: Record<string, Tone> = {
  critical: 'critical',
  high: 'high',
  medium: 'medium',
  low: 'low',
  info: 'info',
};

const GRADE_TONE: Record<string, Tone> = {
  'A+': 'brand',
  A: 'brand',
  B: 'low',
  C: 'medium',
  D: 'high',
  E: 'critical',
  F: 'critical',
  T: 'critical',
  X: 'critical',
};

function Chip({
  tone = 'info',
  children,
  mono = false,
}: {
  tone?: Tone;
  children: React.ReactNode;
  mono?: boolean;
}) {
  return <span className={`r-chip r-chip--${tone}${mono ? ' font-mono' : ''}`}>{children}</span>;
}

function Section({
  title,
  note,
  children,
  className = '',
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`mt-9 first:mt-0 ${className}`}>
      <h2 className="r-section-title">{title}</h2>
      {note && <p className="r-section-note">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function ScanReportPage() {
  const { id } = useParams();
  const [scan, setScan] = useState<any>(null);
  const [orgName, setOrgName] = useState('');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // Share state lives here rather than in a child: the link is created once per report and the
  // toolbar needs to show the busy/ready/error outcome in place.
  const [shareBusy, setShareBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [shareNote, setShareNote] = useState('');

  useEffect(() => {
    if (!id) return;
    authFetch(`/api/scans/${id}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Report unavailable');
        const data = await res.json();
        setScan(data.scan);
        setOrgName(data.organization?.name || '');
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="report-doc flex min-h-screen items-center justify-center bg-canvas text-sm text-subtle">
        Loading report…
      </div>
    );
  }
  if (failed || !scan) {
    return (
      <div className="report-doc flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas text-sm text-subtle">
        <p>Report not available for this scan.</p>
        <Link href="/dashboard/scans" className="text-brandLight hover:underline">
          Back to scans
        </Link>
      </div>
    );
  }

  const summary = scan.executiveSummary || {};
  const stats = scan.statistics || {};
  const assets: any[] = scan.assets || [];
  const cloudAssets: any[] = scan.cloudAssets || [];
  const dns = scan.dnsAnalysis || null;

  // Findings used to be flattened without the host they belong to, so the table could only show
  // "Port 443" and the reader could not tell which service the row described.
  const findings = assets.flatMap((a: any) =>
    (a.findings || []).map((f: any) => ({ ...f, host: a.subdomain, port: a.port, service: a.service }))
  );
  const webVulns = assets.flatMap((a: any) =>
    (a.webVulns || []).map((v: any) => ({ ...v, host: a.subdomain, port: a.port }))
  );
  const reportedFindings = findings.filter((f: any) => f.severity !== 'info');

  // The engine reports the same weakness once per endpoint (four cookie flags became four
  // identical cards). Group by the finding itself and list the endpoints underneath so the
  // reader sees each issue once instead of scrolling a wall of near-duplicates.
  const vulnGroups: {
    key: string;
    severity: string;
    type: string;
    description: string;
    confidence?: string;
    endpoints: { host: string; port: number }[];
  }[] = [];
  for (const v of webVulns as any[]) {
    const key = `${v.severity}|${v.type}|${v.description}`;
    const existing = vulnGroups.find((g) => g.key === key);
    if (existing) existing.endpoints.push({ host: v.host, port: v.port });
    else
      vulnGroups.push({
        key,
        severity: v.severity,
        type: v.type,
        description: v.description,
        confidence: v.confidence,
        endpoints: [{ host: v.host, port: v.port }],
      });
  }

  // Discovered links often carry a cache buster (?1795748189), so the same path used to be
  // printed four times. Compare on the path itself and flatten the query into a marker.
  const pathLabel = (ep: string) => {
    const path = ep.replace(/^https?:\/\/[^/]+/, '') || '/';
    const [base] = path.split('?');
    return base || '/';
  };
  const discoveredHosts = assets
    .filter((a: any) => a.discoveredEndpoints?.length > 0)
    .map((a: any) => {
      const seen = new Set<string>();
      const paths: string[] = [];
      for (const ep of a.discoveredEndpoints as string[]) {
        const label = pathLabel(ep);
        if (seen.has(label)) continue;
        seen.add(label);
        paths.push(label);
      }
      return { id: a.id, subdomain: a.subdomain, port: a.port, paths };
    });

  const severityCount = (severity: string) => {
    const web = findings.filter((f: any) => f.severity === severity).length;
    const cloud = cloudAssets.filter((c: any) => c.severity === severity).length;
    return web + cloud;
  };

  const risk = RISK[summary.overallRisk] || RISK.UNKNOWN;
  const score = Math.max(0, Math.min(100, Number(summary.riskScore) || 0));
  const mix = (['critical', 'high', 'medium', 'low'] as const)
    .map((s) => ({ s, n: severityCount(s) }))
    .filter((x) => x.n > 0);

  const generated = new Date(scan.completedAt || scan.createdAt);
  const started = new Date(scan.createdAt);
  const fmt = (d: Date) =>
    d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  const kpis = [
    { label: 'Subdomains', value: stats.totalSubdomains || 0 },
    { label: 'Services', value: stats.totalAssets || 0 },
    { label: 'Cloud', value: stats.totalCloudAssets || 0 },
    { label: 'CVEs', value: stats.totalCVEs || 0 },
    { label: 'Web vulns', value: stats.totalWebVulns || 0 },
    { label: 'TLS', value: stats.sslIssues || 0 },
  ];

  const severityRows = (['critical', 'high', 'medium', 'low', 'info'] as const).map((s) => ({
    key: s,
    count: severityCount(s),
    bar:
      s === 'critical' ? 'bg-sev-critical' : s === 'high' ? 'bg-sev-high' : s === 'medium' ? 'bg-sev-medium' : s === 'low' ? 'bg-sev-low' : 'bg-lineStrong',
  }));
  const severityTotal = severityRows.reduce((n, r) => n + r.count, 0) || 1;

  /** Creates (or reuses) the public link and puts it on the clipboard. */
  const shareReport = async () => {
    if (shareBusy || !scan?.id) return;
    setShareBusy(true);
    setShareNote('');
    try {
      const res = await authFetch(`/api/scans/${scan.id}/share`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        setShareNote(data.error || 'Could not create a link');
        return;
      }
      setShareUrl(data.url);
      try {
        await navigator.clipboard.writeText(data.url);
        setShareNote(data.reused ? 'Link copied (existing link)' : 'Link copied · valid 30 days');
      } catch {
        setShareNote('Link ready — copy it from the box below');
      }
    } catch {
      setShareNote('Network error');
    } finally {
      setShareBusy(false);
    }
  };

  return (
    <div className="report-doc min-h-screen bg-canvas text-body">
      {/* Screen-only toolbar. `no-print` keeps it out of the PDF. */}
      <div className="no-print sticky top-16 z-20 border-b border-line bg-canvas/85 backdrop-blur">
        <div className="mx-auto flex max-w-[900px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href={`/dashboard/scans/${scan.id}`} className="text-[13px] text-muted transition-colors hover:text-heading">
              ← Scan
            </Link>
            <span className="hidden text-lineStrong sm:inline" aria-hidden>
              /
            </span>
            <span className="truncate font-mono text-[12.5px] text-heading">{scan.target}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] text-subtle sm:inline">A4 · ink-friendly</span>
            <button
              type="button"
              onClick={shareReport}
              disabled={shareBusy}
              className="rounded-md border border-lineStrong px-3.5 py-2 text-[13px] font-medium text-heading transition-colors hover:border-brand/60 disabled:opacity-50"
            >
              {shareBusy ? 'Creating…' : 'Share link'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-md bg-brand px-3.5 py-2 text-[13px] font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6]"
            >
              Download PDF
            </button>
          </div>
        </div>
        {(shareUrl || shareNote) && (
          <div className="mx-auto max-w-[900px] px-4 pb-3 sm:px-6">
            {shareUrl && (
              <input
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full rounded-md border border-line bg-panel px-3 py-2 font-mono text-[11.5px] text-heading"
              />
            )}
            {shareNote && <p className="mt-1.5 text-[11.5px] text-muted">{shareNote}</p>}
          </div>
        )}
      </div>

      <div className="r-doc-shell mx-auto max-w-[900px] px-4 py-7 sm:px-6 sm:py-9">
        {/* Runs at the top of every printed page. */}
        <div className="print-brand print-only">
          <span>ShadowSurface · External exposure report</span>
          <span>{scan.target}</span>
        </div>

        <article className="r-sheet px-6 py-7 sm:px-10 sm:py-10">
          <header className="border-b border-line pb-6">
            <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-brandLight">
              External exposure report
            </p>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-[1.9rem] font-semibold leading-tight tracking-[-0.02em] text-heading">
                  {scan.target || orgName || 'ShadowSurface'}
                </h1>
                <p className="mt-1.5 text-[13px] text-muted">
                  {orgName ? `${orgName} · ` : ''}
                  {scan.scanType ? `${scan.scanType.charAt(0).toUpperCase()}${scan.scanType.slice(1)} scan` : 'Scan'}
                  {scan.durationSeconds ? ` · ${Math.round(scan.durationSeconds)}s` : ''}
                </p>
              </div>
              <dl className="grid shrink-0 gap-1 text-right text-[11.5px] text-muted">
                <div>
                  <dt className="inline text-subtle">Report </dt>
                  <dd className="inline font-mono text-heading">{String(scan.id).slice(0, 8)}</dd>
                </div>
                <div>
                  <dt className="inline text-subtle">Started </dt>
                  <dd className="inline">{fmt(started)}</dd>
                </div>
                <div>
                  <dt className="inline text-subtle">Generated </dt>
                  <dd className="inline">{fmt(generated)}</dd>
                </div>
              </dl>
            </div>
          </header>

          {/* Risk + headline metrics read as one block, so the first screen answers "how bad is it". */}
          <div className="r-avoid mt-6 grid gap-4 sm:grid-cols-[1.35fr_1fr]">
            <div className="rounded-xl border border-line bg-panelAlt p-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Overall risk</p>
              <div className="mt-1.5 flex items-baseline gap-3">
                <span
                  className={`text-[1.75rem] font-semibold leading-none ${
                    risk.tone === 'critical'
                      ? 'text-sev-critical'
                      : risk.tone === 'high'
                        ? 'text-sev-high'
                        : risk.tone === 'medium'
                          ? 'text-sev-medium'
                          : risk.tone === 'low'
                            ? 'text-sev-low'
                            : 'text-body'
                  }`}
                >
                  {risk.label}
                </span>
                <span className="r-num font-mono text-[12px] text-muted">{score}/100</span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line" role="presentation">
                <div
                  className={`h-full rounded-full ${
                    risk.tone === 'critical'
                      ? 'bg-sev-critical'
                      : risk.tone === 'high'
                        ? 'bg-sev-high'
                        : risk.tone === 'medium'
                          ? 'bg-sev-medium'
                          : risk.tone === 'low'
                            ? 'bg-sev-low'
                            : 'bg-lineStrong'
                  }`}
                  style={{ width: `${Math.max(score, 2)}%` }}
                />
              </div>
              <p className="mt-3 text-[12px] text-muted">
                {mix.length ? mix.map((m) => `${m.n} ${m.s}`).join(' · ') : 'No findings recorded'}
              </p>
            </div>

            <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
              {[
                { label: 'Services', value: assets.length },
                { label: 'Findings', value: reportedFindings.length + cloudAssets.length },
                { label: 'Web vulns', value: webVulns.length },
              ].map((m) => (
                <div key={m.label} className="flex flex-col justify-center bg-panel px-3 py-4 text-center">
                  <dd className="r-num font-mono text-[20px] leading-none text-heading">{m.value}</dd>
                  <dt className="mt-1.5 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    {m.label}
                  </dt>
                </div>
              ))}
            </dl>
          </div>

          {/* A tinted warning slab used to out-shout the risk score, so the notice stays neutral and
              only the heading carries weight. */}
          {(scan.coverage?.inconclusive || (summary.scanLimitations?.length || 0) > 0) && (
            <div className="r-avoid mt-4 rounded-xl border border-line bg-panelAlt p-4">
              <p className="text-[12.5px] font-semibold text-heading">
                {scan.coverage?.inconclusive
                  ? 'No evidence collected — this is not a clean result'
                  : 'Coverage limitation'}
              </p>
              {(summary.scanLimitations || []).map((l: string) => (
                <p key={l} className="mt-1.5 text-[12px] leading-relaxed text-body">
                  {l}
                </p>
              ))}
              {scan.coverage && (
                <p className="mt-2 font-mono text-[10.5px] text-subtle">
                  {scan.coverage.resolvedSubdomains} resolved · {scan.coverage.scannedAssets} responding ·{' '}
                  {scan.coverage.unreachable} unreachable
                </p>
              )}
            </div>
          )}

          <dl className="mt-6 grid grid-cols-3 gap-y-4 border-y border-line py-4 sm:grid-cols-6">
            {kpis.map((k) => (
              <div key={k.label}>
                <dd className={`r-num font-mono text-[17px] leading-none ${k.value > 0 ? 'text-heading' : 'text-muted'}`}>
                  {k.value}
                </dd>
                <dt className="mt-1 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-muted">{k.label}</dt>
              </div>
            ))}
          </dl>

          <Section title="Severity distribution">
            {/* One stacked bar reads faster than five near-empty rows and survives printing. */}
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-line">
              {severityRows
                .filter((r) => r.count > 0)
                .map((r) => (
                  <span
                    key={r.key}
                    className={r.bar}
                    style={{ width: `${(r.count / severityTotal) * 100}%` }}
                    title={`${r.count} ${r.key}`}
                  />
                ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
              {severityRows.map((r) => (
                <span key={r.key} className="flex items-center gap-2 text-[11.5px] text-muted">
                  <span className={`h-2 w-2 rounded-full ${r.count > 0 ? r.bar : 'bg-lineStrong'}`} aria-hidden />
                  <span className="capitalize">{r.key}</span>
                  <span className={`r-num font-mono ${r.count > 0 ? 'text-heading' : 'text-subtle'}`}>{r.count}</span>
                </span>
              ))}
            </div>
          </Section>

          {summary.threatActors?.length > 0 && (
            <Section title="Likely threat actors">
              <div className="flex flex-wrap gap-1.5">
                {summary.threatActors.map((actor: string) => (
                  <Chip key={actor} tone="high">
                    {actor}
                  </Chip>
                ))}
              </div>
            </Section>
          )}

          {assets.length > 0 && (
            <Section
              title={`Discovered services (${assets.length})`}
              note="Every responding endpoint. The port is part of the endpoint value, so a service is never listed without where it answers."
            >
              <div className="-mx-1 overflow-x-auto print:overflow-visible">
                <table className="r-table">
                  <thead>
                    <tr>
                      <th className="w-[24%]">Host</th>
                      <th className="w-[13%]">Endpoint</th>
                      <th className="hidden w-[13%] sm:table-cell">IP</th>
                      <th className="hidden w-[20%] sm:table-cell">Stack</th>
                      <th className="hidden w-[12%] sm:table-cell">WAF</th>
                      <th className="hidden w-[8%] sm:table-cell">TLS</th>
                      <th className="w-[6%] text-right">Risk</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assets.map((a: any) => {
                      const scheme = a.port === 443 || a.port === 8443 ? 'https' : a.port === 80 || a.port === 8080 ? 'http' : a.service || 'tcp';
                      const stack: Array<{ name: string; version?: string | null }> = a.technologies?.length
                        ? a.technologies
                        : a.technology
                          ? [{ name: a.technology, version: a.version }]
                          : [];
                      return (
                        <tr key={a.id}>
                          <td className="whitespace-nowrap">
                            <span className="font-medium text-heading">{a.subdomain}</span>
                            {a.cves?.length > 0 && (
                              <span className="ml-1.5 align-middle">
                                <Chip tone="critical">{a.cves.length} CVE</Chip>
                              </span>
                            )}
                            {a.discoveredEndpoints?.length > 0 && (
                              <div className="mt-1 text-[10.5px] text-subtle">
                                {a.discoveredEndpoints.length} path{a.discoveredEndpoints.length === 1 ? '' : 's'}
                              </div>
                            )}
                          </td>
                          <td>
                            <span className="r-endpoint">
                              <b>{a.port}</b>
                              <span>{scheme}</span>
                            </span>
                          </td>
                          <td className="hidden font-mono text-[11.5px] text-muted sm:table-cell">{a.ip || '—'}</td>
                          <td className="hidden sm:table-cell">
                            {stack.length ? (
                              <span className="flex flex-wrap gap-1">
                                {stack.slice(0, 3).map((t) => (
                                  <Chip key={`${t.name}-${t.version || ''}`} tone="info">
                                    {t.name}
                                    {t.version ? ` ${t.version}` : ''}
                                  </Chip>
                                ))}
                                {stack.length > 3 && <span className="text-[10.5px] text-subtle">+{stack.length - 3}</span>}
                              </span>
                            ) : (
                              <span className="text-subtle">—</span>
                            )}
                          </td>
                          <td className="hidden sm:table-cell">{a.waf ? <span className="text-[11.5px] text-body">{a.waf}</span> : <span className="text-subtle">—</span>}</td>
                          <td className="hidden sm:table-cell">
                            {a.sslGrade ? (
                              <Chip tone={GRADE_TONE[a.sslGrade] || 'info'} mono>
                                {a.sslGrade}
                              </Chip>
                            ) : (
                              <span className="text-subtle">—</span>
                            )}
                          </td>
                          <td className="r-num text-right font-mono text-[12px]">{a.riskScore ?? 0}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {assets.some((a: any) => a.cves?.length > 0) && (
                <p className="r-section-note">
                  CVE matches come from detected component versions (banner and fingerprint). They indicate a
                  component may be affected — no CVE was exploited during this scan.
                </p>
              )}
            </Section>
          )}

          {assets.some((a: any) => a.discoveredEndpoints?.length > 0) && (
            <Section
              title="Discovered paths"
              note="Same-origin links, forms and API routes found in fetched pages. Informational: pages that are reachable from outside and therefore worth reviewing."
            >
              <div className="space-y-1.5">
                {discoveredHosts.map((h) => (
                  <div key={`ep-${h.id}`} className="r-avoid flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    <span className="mr-1 font-mono text-[11.5px] text-heading">
                      {h.subdomain}
                      <span className="text-subtle">:{h.port}</span>
                    </span>
                    {h.paths.slice(0, 12).map((path) => (
                      <Chip key={path} mono>
                        {path}
                      </Chip>
                    ))}
                    {h.paths.length > 12 && (
                      <span className="text-[10.5px] text-subtle">+{h.paths.length - 12}</span>
                    )}
                  </div>
                ))}
              </div>
            </Section>
          )}

          {webVulns.length > 0 && (
            <Section
              title={`Web vulnerabilities (${webVulns.length})`}
              note={
                vulnGroups.length < webVulns.length
                  ? `Grouped by issue: ${vulnGroups.length} distinct weakness${vulnGroups.length === 1 ? '' : 'es'} across ${webVulns.length} endpoints.`
                  : undefined
              }
            >
              <ul className="space-y-2">
                {vulnGroups.map((v) => (
                  <li key={v.key} className="r-avoid rounded-lg border border-line bg-panelAlt px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip tone={SEVERITY_TONE[v.severity] || 'info'}>{v.severity}</Chip>
                      <span className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-body">
                        {String(v.type || '').replace(/_/g, ' ')}
                      </span>
                      {v.confidence && <span className="text-[10.5px] text-subtle">confidence: {v.confidence}</span>}
                      <span className="ml-auto font-mono text-[10.5px] text-subtle">
                        {v.endpoints.length} endpoint{v.endpoints.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-body">{v.description}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {v.endpoints.map((e) => (
                        <span key={`${e.host}-${e.port}`} className="r-endpoint">
                          <b>{e.port}</b>
                          <span>{e.host}</span>
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {reportedFindings.length > 0 && (
            <Section title={`Security findings (${reportedFindings.length})`}>
              <div className="-mx-1 overflow-x-auto print:overflow-visible">
                <table className="r-table r-stack">
                <thead>
                  <tr>
                    <th className="w-[88px]">Severity</th>
                    <th className="w-[112px]">Check</th>
                    <th className="w-[150px]">Endpoint</th>
                    <th>Observation</th>
                  </tr>
                </thead>
                <tbody>
                  {reportedFindings.map((f: any, i: number) => (
                    <tr key={i}>
                      <td>
                        <Chip tone={SEVERITY_TONE[f.severity] || 'info'}>{f.severity}</Chip>
                      </td>
                      <td className="text-[11.5px] uppercase tracking-[0.03em] text-muted">
                        {String(f.type || '').replace(/_/g, ' ')}
                      </td>
                      <td className="whitespace-nowrap font-mono text-[11.5px] text-body">
                        {f.host}
                        <span className="text-subtle">:{f.port}</span>
                      </td>
                      <td className="leading-relaxed">{f.description}</td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
            </Section>
          )}

          {cloudAssets.length > 0 && (
            <Section title={`Cloud misconfigurations (${cloudAssets.length})`}>
              <ul className="space-y-2">
                {cloudAssets.map((c: any) => (
                  <li key={c.id} className="r-avoid flex items-start justify-between gap-4 rounded-lg border border-line bg-panelAlt px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">{c.provider}</p>
                      <p className="truncate font-mono text-[12px] text-heading">{c.resourceId}</p>
                      <p className="mt-0.5 text-[12px] text-body">{c.misconfigurations?.[0]?.description || ''}</p>
                    </div>
                    <Chip tone={SEVERITY_TONE[c.severity] || 'info'}>{c.severity}</Chip>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {assets.some((a: any) => a.sslInfo) && (
            <Section title="TLS certificates">
              <div className="-mx-1 overflow-x-auto print:overflow-visible">
              <table className="r-table">
                <thead>
                  <tr>
                    <th className="w-[22%]">Host</th>
                    <th className="w-[11%]">Endpoint</th>
                    <th className="w-[8%]">Grade</th>
                    <th className="hidden w-[30%] sm:table-cell">Issuer</th>
                    <th className="hidden w-[10%] sm:table-cell">Version</th>
                    <th className="hidden w-[11%] sm:table-cell">Valid to</th>
                    <th className="w-[8%] text-right">Days left</th>
                  </tr>
                </thead>
                <tbody>
                  {assets
                    .filter((a: any) => a.sslInfo)
                    .map((a: any) => (
                      <tr key={`ssl-${a.id}`}>
                        <td className="whitespace-nowrap font-medium text-heading">{a.subdomain}</td>
                        <td>
                          <span className="r-endpoint">
                            <b>{a.port}</b>
                            <span>tls</span>
                          </span>
                        </td>
                        <td>{a.sslGrade ? <Chip tone={GRADE_TONE[a.sslGrade] || 'info'} mono>{a.sslGrade}</Chip> : <span className="text-subtle">—</span>}</td>
                        <td className="hidden text-[11.5px] text-muted sm:table-cell">{a.sslInfo.issuer || '—'}</td>
                        <td className="hidden whitespace-nowrap font-mono text-[11px] text-muted sm:table-cell">{a.sslInfo.tlsVersion || '—'}</td>
                        <td className="hidden whitespace-nowrap text-[11.5px] text-muted sm:table-cell">
                          {a.sslInfo.validTo ? new Date(a.sslInfo.validTo).toLocaleDateString('en-GB') : '—'}
                        </td>
                        <td className="text-right">
                          {typeof a.sslInfo.daysRemaining === 'number' ? (
                            <span
                              className={`r-num font-mono text-[11.5px] ${
                                a.sslInfo.daysRemaining < 7
                                  ? 'text-sev-critical'
                                  : a.sslInfo.daysRemaining < 30
                                    ? 'text-sev-high'
                                    : 'text-body'
                              }`}
                            >
                              {a.sslInfo.daysRemaining}
                            </span>
                          ) : (
                            <span className="text-subtle">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
                </table>
              </div>
            </Section>
          )}

          {dns && (
            <Section title="DNS and email authentication">
              <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
                <div className="min-w-0 rounded-lg border border-line bg-panelAlt p-4">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-muted">Email security</p>
                  <dl className="mt-2 space-y-1.5 text-[12px]">
                    {[
                      { k: 'SPF', v: dns.spfPolicy, good: dns.spfPolicy === 'strict', bad: dns.spfPolicy && dns.spfPolicy !== 'strict' },
                      { k: 'DMARC', v: dns.dmarcPolicy, good: dns.dmarcPolicy === 'reject', bad: dns.dmarcPolicy && dns.dmarcPolicy !== 'reject' },
                      { k: 'DKIM', v: dns.dkimPresent === true ? 'detected' : null, good: dns.dkimPresent === true, bad: false },
                    ].map((row) => (
                      <div key={row.k} className="flex justify-between gap-3">
                        <dt className="text-muted">{row.k}</dt>
                        <dd className={`font-semibold ${row.good ? 'text-brand' : row.bad ? 'text-sev-medium' : 'text-subtle'}`}>
                          {row.v || 'not determined'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <div className="min-w-0 rounded-lg border border-line bg-panelAlt p-4">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-muted">Records</p>
                  <ul className="mt-2 space-y-1">
                    {(dns.records || []).slice(0, 8).map((r: any, i: number) => (
                      <li key={i} className="flex min-w-0 gap-2 text-[11px]">
                        <span className="w-9 shrink-0 font-mono text-muted">{r.type}</span>
                        <span className="truncate text-body">{r.value}</span>
                      </li>
                    ))}
                    {(dns.records || []).length === 0 && <li className="text-[11px] text-subtle">No records captured</li>}
                  </ul>
                </div>
              </div>
            </Section>
          )}

          {summary.recommendations?.length > 0 && (
            <Section title="Recommendations">
              <ol className="space-y-2">
                {summary.recommendations.map((r: string, i: number) => (
                  <li key={i} className="r-avoid flex gap-3 text-[12.5px] leading-relaxed text-body">
                    <span className="r-num mt-px font-mono text-[11px] text-brand">{String(i + 1).padStart(2, '0')}</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ol>
            </Section>
          )}

          <footer className="mt-10 border-t border-line pt-5">
            <p className="text-[11px] text-subtle">
              Generated by ShadowSurface — external exposure visibility platform. Confidential; prepared for{' '}
              {orgName || scan.target}. Black-box testing only: authenticated areas, business logic and social
              engineering were not assessed, so a missing finding is not proof that a weakness does not exist.
            </p>
          </footer>
        </article>
      </div>

      {/* Repeats at the bottom of every printed page. */}
      <div className="print-footer print-only">
        <span>ShadowSurface · {scan.target}</span>
        <span>Confidential · {String(scan.id).slice(0, 8)}</span>
      </div>
    </div>
  );
}
