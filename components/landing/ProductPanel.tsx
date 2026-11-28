const NAV = ['Overview', 'Scans', 'Assets', 'Findings', 'Reports', 'Domains'];

const ASSETS = [
  { host: 'acme-corp.com', port: 443, svc: 'HTTPS', risk: 58 },
  { host: 'api.acme-corp.com', port: 443, svc: 'HTTPS', risk: 61 },
  { host: 'dev.acme-corp.com', port: 8080, svc: 'Jenkins', risk: 78 },
  { host: 'mail.acme-corp.com', port: 443, svc: 'SMTP', risk: 44 },
  { host: 'vpn.acme-corp.com', port: 10443, svc: 'SSL-VPN', risk: 82 },
];

const FINDINGS = [
  {
    sev: 'critical',
    tone: 'border-sev-critical/35 bg-sev-critical/10 text-sev-critical',
    text: 'Jenkins panel reachable without authentication',
    host: 'dev.acme-corp.com:8080',
  },
  {
    sev: 'high',
    tone: 'border-sev-high/35 bg-sev-high/10 text-sev-high',
    text: 'CVE-2023-44487 · HTTP/2 rapid reset',
    host: 'api.acme-corp.com:443',
  },
  {
    sev: 'medium',
    tone: 'border-sev-medium/35 bg-sev-medium/10 text-sev-medium',
    text: '6 baseline security headers absent',
    host: 'acme-corp.com:443',
  },
];

function riskTone(score: number) {
  if (score >= 70) return 'text-sev-critical';
  if (score >= 40) return 'text-sev-high';
  return 'text-sev-low';
}

export default function ProductPanel() {
  return (
    <div className="overflow-hidden rounded-[6px] border border-line bg-panel shadow-[0_1px_0_rgba(255,255,255,0.04)_inset,0_30px_80px_-40px_rgba(0,0,0,0.9)]">
      {/* window chrome — the console framing is what makes this read as software, not a mock-up */}
      <div className="flex items-center justify-between border-b border-line bg-panelAlt px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2 font-mono text-[11.5px] text-subtle">
          <span aria-hidden className="grid h-2.5 w-2.5 shrink-0 grid-cols-2 gap-px">
            <span className="bg-brand" />
            <span className="bg-brand/30" />
            <span className="bg-brand/30" />
            <span className="bg-brand" />
          </span>
          <span className="truncate text-body">shadowsurface.app</span>
          <span className="text-lineStrong">/</span>
          <span className="truncate">scans / 4f2a</span>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-sev-low">
          <span className="h-1 w-1 rounded-full bg-sev-low" />
          complete
        </span>
      </div>

      <div className="grid sm:grid-cols-[112px_minmax(0,1fr)]">
        <div className="hidden border-r border-line py-3 sm:block">
          {NAV.map((n) => (
            <div
              key={n}
              className={`px-3 py-1.5 text-[11.5px] ${
                n === 'Scans'
                  ? 'border-l-2 border-brand bg-brand/10 text-heading'
                  : 'border-l-2 border-transparent text-subtle'
              }`}
            >
              {n}
            </div>
          ))}
        </div>

        <div>
          <div className="flex items-baseline justify-between px-4 pt-4">
            <div>
              <div className="text-[13.5px] font-semibold text-heading">acme-corp.com</div>
              <div className="mt-0.5 font-mono text-[11px] text-subtle">full scan · 34 ports · 61s</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-[0.09em] text-subtle">Risk</div>
              <div className="font-mono text-[19px] leading-none text-sev-high">61</div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-px border-y border-line bg-line">
            {[
              { v: '12', l: 'assets' },
              { v: '34', l: 'ports' },
              { v: '3', l: 'cves' },
              { v: '9', l: 'findings' },
            ].map((s) => (
              <div key={s.l} className="bg-panel px-3 py-2">
                <div className="font-mono text-[14px] leading-none text-heading">{s.v}</div>
                <div className="mt-1 text-[10px] uppercase tracking-[0.05em] text-subtle">{s.l}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_66px_42px_38px] gap-2 px-4 pb-1 pt-2.5 text-[10px] uppercase tracking-[0.06em] text-subtle">
            <span>asset</span>
            <span className="text-right">service</span>
            <span className="text-right">risk</span>
            <span className="text-right">port</span>
          </div>

          <ul>
            {ASSETS.map((a) => (
              <li
                key={a.host}
                className="grid grid-cols-[minmax(0,1fr)_66px_42px_38px] items-center gap-2 border-b border-line/60 px-4 py-1.5 last:border-b-0"
              >
                <span className="min-w-0 truncate font-mono text-[11px] text-body">{a.host}</span>
                <span className="truncate text-right font-mono text-[10px] text-subtle">{a.svc}</span>
                <span className={`text-right font-mono text-[10.5px] ${riskTone(a.risk)}`}>{a.risk}</span>
                <span className="text-right font-mono text-[10.5px] text-subtle">{a.port}</span>
              </li>
            ))}
          </ul>

          <div className="border-t border-line px-4 py-3">
            <div className="text-[10px] uppercase tracking-[0.06em] text-subtle">latest findings</div>
            <ul className="mt-2 space-y-2">
              {FINDINGS.map((f) => (
                <li key={f.text} className="flex items-start gap-2">
                  <span
                    className={`shrink-0 rounded-[3px] border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase leading-tight ${f.tone}`}
                  >
                    {f.sev}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11.5px] leading-snug text-body">{f.text}</span>
                    <span className="mt-0.5 block font-mono text-[10px] text-subtle">{f.host}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
