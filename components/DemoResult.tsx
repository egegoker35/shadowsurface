'use client';

const SEVERITY: Record<string, string> = {
  critical: 'text-sev-critical bg-sev-critical/10 border-sev-critical/30',
  high: 'text-sev-high bg-sev-high/10 border-sev-high/30',
  medium: 'text-sev-medium bg-sev-medium/10 border-sev-medium/30',
  low: 'text-sev-low bg-sev-low/10 border-sev-low/30',
  info: 'text-muted bg-panelAlt border-line',
};

function Badge({ severity }: { severity: string }) {
  const tone = SEVERITY[severity] || SEVERITY.info;
  return (
    <span
      className={`shrink-0 rounded-[3px] border px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.04em] ${tone}`}
    >
      {severity}
    </span>
  );
}

export default function DemoResult({ result }: { result: any }) {
  if (!result) return null;
  const subdomains: string[] = result.subdomains || [];
  const assets: any[] = result.assets || [];
  const cloudAssets: any[] = result.cloudAssets || [];

  // Tag every finding with the host it came from: the flat list showed the same header finding
  // twice with no indication that two different assets produced it.
  const findings = [
    ...assets.flatMap((a: any) => (a.findings || []).map((f: any) => ({ ...f, host: a.subdomain }))),
    ...cloudAssets.map((c: any) => ({ ...c, host: c.resourceId || 'cloud', severity: c.severity || 'high' })),
  ];
  // The demo returns one entry per responding service, not a separate port list. Reading
  // result.ports left the "Open ports" count stuck at 0 on every scan.
  const ports = Array.from(new Map(assets.map((a: any) => [a.port, { port: a.port, service: a.service }])).values());

  // Risk comes from the scanner that produced the result, using the same weights as the full
  // report. Recomputing it here with a second formula made the demo and the report disagree.
  const riskScore = Number(result.executiveSummary?.riskScore)
    || Math.max(0, ...assets.map((a: any) => Number(a.riskScore) || 0));

  // A domain with no responding service is not a "0 risk" domain: reporting 0 would look like
  // a clean bill of health for a host that was never actually inspected.
  const reachable = assets.length > 0;
  const analyzedHosts = Number(result.analyzedHosts) || Math.min(subdomains.length, 15);

  const metrics = [
    { value: subdomains.length, label: 'Subdomains' },
    { value: ports.length, label: 'Open ports' },
    { value: findings.length, label: 'Findings' },
    { value: reachable ? riskScore : '—', label: reachable ? 'Risk score' : 'Risk score (no host)' },
  ];

  return (
    <div className="mt-6 overflow-hidden rounded-md border border-line bg-panel">
      <dl className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4">
        {metrics.map((m) => (
          <div key={m.label} className="bg-panel px-4 py-3">
            <dt className="text-[11.5px] font-medium text-muted">{m.label}</dt>
            <dd className="mt-1 font-mono text-[20px] leading-none text-heading">{m.value}</dd>
          </div>
        ))}
      </dl>

      {!reachable && (
        <div className="border-b border-line px-4 py-3.5">
          <p className="text-[13px] leading-[1.6] text-body">
            None of the {analyzedHosts} host(s) we resolved answered on HTTP or HTTPS. The domain may
            be parked, firewalled, or serve only non-web protocols, so there is nothing to grade yet.
          </p>
        </div>
      )}

      {subdomains.length > 0 && (
        <div className="border-b border-line px-4 py-3.5">
          <h4 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-subtle">
            Subdomains discovered
          </h4>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {subdomains.slice(0, 24).map((s: string, i: number) => (
              <span
                key={i}
                className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11.5px] text-body"
              >
                {s}
              </span>
            ))}
            {subdomains.length > 24 && (
              <span className="px-1 py-0.5 font-mono text-[11.5px] text-subtle">
                +{subdomains.length - 24}
              </span>
            )}
          </div>
          {analyzedHosts < subdomains.length && (
            <p className="mt-2 text-[12px] text-subtle">
              HTTP checks ran on the first {analyzedHosts} hosts, apex and www first.
            </p>
          )}
        </div>
      )}

      {ports.length > 0 && (
        <div className="border-b border-line px-4 py-3.5">
          <h4 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-subtle">Open ports</h4>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ports.slice(0, 24).map((p: any, i: number) => (
              <span
                key={i}
                className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11.5px] text-body"
              >
                {p.port} <span className="text-subtle">{p.service || 'unknown'}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {findings.length > 0 && (
        <div className="border-b border-line px-4 py-3.5">
          <h4 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-subtle">
            Security findings
          </h4>
          <ul className="mt-1">
            {findings.slice(0, 6).map((f: any, i: number) => (
              <li key={i} className="border-b border-line py-2.5 last:border-b-0">
                {f.host && <div className="mb-1 font-mono text-[11px] text-subtle">{f.host}</div>}
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[13.5px] leading-snug text-body">{f.description}</span>
                  <Badge severity={f.severity} />
                </div>
              </li>
            ))}
          </ul>
          {findings.length > 6 && (
            <p className="mt-2 text-[12px] text-subtle">+{findings.length - 6} more in the full report</p>
          )}
        </div>
      )}

      <p className="px-4 py-3 text-[12.5px] leading-[1.6] text-muted">
        Limited preview. Full scans add CVE mapping, cloud misconfiguration checks, TLS analysis and a
        downloadable PDF report.
      </p>
    </div>
  );
}
