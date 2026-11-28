const ROWS = [
  {
    host: 'example-corp.com',
    port: 443,
    service: 'HTTPS',
    tech: 'nginx 1.24.0',
    risk: 58,
    findings: ['Missing security headers (6)', 'TLS 1.2 only'],
  },
  {
    host: 'api.example-corp.com',
    port: 443,
    service: 'HTTPS',
    tech: 'Node.js 18.17',
    risk: 61,
    findings: ['CVE-2023-44487 · HTTP/2', 'HSTS absent'],
  },
  {
    host: 'dev.example-corp.com',
    port: 8080,
    service: 'HTTP',
    tech: 'Jenkins 2.401',
    risk: 78,
    findings: ['Exposed admin panel /manage', 'No TLS'],
  },
  {
    host: 'mail.example-corp.com',
    port: 443,
    service: 'HTTPS',
    tech: 'Exchange 2019',
    risk: 44,
    findings: ['SPF softfail'],
  },
];

function riskTone(score: number) {
  if (score >= 70) return 'text-[#9E3B31] bg-[#9E3B31]/8 border-[#9E3B31]/25';
  if (score >= 40) return 'text-[#8A5A12] bg-[#8A5A12]/8 border-[#8A5A12]/25';
  return 'text-[#15594A] bg-[#15594A]/8 border-[#15594A]/20';
}

export default function ReportPreview() {
  return (
    <div className="divide-y divide-line rounded-[4px] border border-line bg-panel shadow-[0_1px_2px_rgba(23,25,28,0.04),0_8px_24px_-12px_rgba(23,25,28,0.12)]">
      <div className="flex items-start justify-between px-5 py-4">
        <div>
          <div className="text-[11.5px] font-medium uppercase tracking-[0.08em] text-subtle">
            Attack surface report
          </div>
          <div className="mt-1 font-serif text-[19px] leading-none text-heading">example-corp.com</div>
        </div>
        <div className="text-right">
          <div className="text-[11.5px] font-medium uppercase tracking-[0.08em] text-subtle">Risk</div>
          <div className="mt-1 font-mono text-[15px] leading-none text-[#8A5A12]">61 / 100</div>
        </div>
      </div>

      <div className="flex items-center justify-between px-5 py-2 text-[11.5px] text-subtle">
        <span>4 assets · 12 hosts</span>
        <span>run 04 · 61s</span>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_44px_40px] gap-2 bg-panelAlt px-5 py-2">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Asset</span>
        <span className="text-right text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Risk</span>
        <span className="text-right text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Port</span>
      </div>

      <ul className="divide-y divide-line">
        {ROWS.map((r) => (
          <li key={r.host + r.port} className="px-5 py-3">
            <div className="grid grid-cols-[minmax(0,1fr)_44px_40px] items-baseline gap-2">
              <span className="min-w-0 truncate font-mono text-[12px] text-heading">{r.host}</span>
              <span
                className={`justify-self-end rounded border px-1.5 py-px font-mono text-[10.5px] leading-tight ${riskTone(
                  r.risk
                )}`}
              >
                {r.risk}
              </span>
              <span className="justify-self-end font-mono text-[10.5px] text-subtle">{r.port}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 text-[11px] text-subtle">
              <span>{r.service}</span>
              <span aria-hidden>·</span>
              <span>{r.tech}</span>
            </div>
            <div className="mt-1.5 space-y-0.5">
              {r.findings.map((f) => (
                <div key={f} className="flex items-start gap-1.5">
                  <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-subtle" />
                  <span className="text-[12px] leading-snug text-body">{f}</span>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between gap-3 px-5 py-3">
        <span className="flex shrink-0 items-center gap-3 text-[11px] text-muted">
          {[
            { label: 'High', n: 1, tone: '#9E3B31' },
            { label: 'Medium', n: 2, tone: '#8A5A12' },
            { label: 'Low', n: 1, tone: '#15594A' },
          ].map((s) => (
            <span key={s.label} className="flex items-center gap-1.5">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.tone }} />
              {s.label} {s.n}
            </span>
          ))}
        </span>
        <span className="shrink-0 font-mono text-[10.5px] uppercase tracking-[0.08em] text-subtle">
          4 findings
        </span>
      </div>
    </div>
  );
}
