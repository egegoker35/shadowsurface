const NAV = ['Overview', 'Scans', 'Assets', 'Findings', 'Reports', 'Domains'];

const ASSETS = [
  { host: 'acme-corp.com', port: 443, svc: 'HTTPS', risk: 58 },
  { host: 'api.acme-corp.com', port: 443, svc: 'HTTPS', risk: 61 },
  { host: 'dev.acme-corp.com', port: 8080, svc: 'Jenkins', risk: 78 },
  { host: 'mail.acme-corp.com', port: 443, svc: 'SMTP', risk: 44 },
  { host: 'vpn.acme-corp.com', port: 10443, svc: 'SSL-VPN', risk: 82 },
];

const FINDINGS = [
  { sev: 'critical', tone: 'text-[#E39A8D] bg-[#E39A8D]/12', text: 'Jenkins panel reachable without authentication', host: 'dev.acme-corp.com' },
  { sev: 'high', tone: 'text-[#E7B287] bg-[#E7B287]/12', text: 'CVE-2023-44487 · HTTP/2 rapid reset', host: 'api.acme-corp.com' },
  { sev: 'medium', tone: 'text-[#DFC88F] bg-[#DFC88F]/12', text: '6 baseline security headers absent', host: 'acme-corp.com' },
];

function riskTone(score: number) {
  if (score >= 70) return 'text-[#E7B287]';
  if (score >= 40) return 'text-[#DFC88F]';
  return 'text-[#7FC0A8]';
}

export default function ProductPanel() {
  return (
    <div className="overflow-hidden rounded-[4px] border border-[#22282B] bg-[#12161A] shadow-[0_1px_2px_rgba(23,25,28,0.08),0_18px_40px_-24px_rgba(23,25,28,0.35)]">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
        <div className="flex items-center gap-2 text-[11.5px] text-white/45">
          <span aria-hidden className="grid h-2.5 w-2.5 grid-cols-2 gap-px">
            <span className="bg-[#57B893]" />
            <span className="bg-white/25" />
            <span className="bg-white/25" />
            <span className="bg-[#57B893]" />
          </span>
          <span className="text-white/70">shadowsurface.app</span>
          <span className="text-white/20">/</span>
          <span>scans / 4f2a</span>
        </div>
        <span className="flex items-center gap-1.5 text-[11px] text-[#7FC0A8]">
          <span className="h-1 w-1 rounded-full bg-[#7FC0A8]" />
          complete
        </span>
      </div>

      <div className="grid sm:grid-cols-[104px_minmax(0,1fr)]">
        <div className="hidden border-r border-white/10 py-3 sm:block">
          {NAV.map((n) => (
            <div
              key={n}
              className={`px-3 py-1.5 text-[11.5px] ${
                n === 'Scans'
                  ? 'border-l-2 border-[#57B893] bg-white/[0.04] text-white'
                  : 'border-l-2 border-transparent text-white/60'
              }`}
            >
              {n}
            </div>
          ))}
        </div>

        <div>
          <div className="flex items-baseline justify-between px-4 pt-3.5">
            <div>
              <div className="text-[13px] font-semibold text-white">acme-corp.com</div>
              <div className="mt-0.5 text-[11px] text-white/60">full scan · 34 ports · 61s</div>
            </div>
            <div className="text-right">
              <div className="text-[10.5px] uppercase tracking-[0.08em] text-white/50">Risk</div>
              <div className="font-mono text-[18px] leading-none text-[#E7B287]">61</div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-px border-y border-white/10 bg-white/10">
            {[
              { v: '12', l: 'assets' },
              { v: '34', l: 'ports' },
              { v: '3', l: 'cves' },
              { v: '9', l: 'findings' },
            ].map((s) => (
              <div key={s.l} className="bg-[#12161A] px-3 py-2">
                <div className="font-mono text-[13.5px] leading-none text-white">{s.v}</div>
                <div className="mt-1 text-[10.5px] text-white/60">{s.l}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_66px_42px_38px] gap-2 px-4 pb-1 pt-2.5 text-[10px] uppercase tracking-[0.06em] text-white/55">
            <span>asset</span>
            <span className="text-right">service</span>
            <span className="text-right">risk</span>
            <span className="text-right">port</span>
          </div>

          <ul>
            {ASSETS.map((a) => (
              <li
                key={a.host}
                className="grid grid-cols-[minmax(0,1fr)_66px_42px_38px] items-center gap-2 border-b border-white/[0.06] px-4 py-1.5 last:border-b-0"
              >
                <span className="min-w-0 truncate font-mono text-[11px] text-white/80">{a.host}</span>
                <span className="truncate text-right font-mono text-[10px] text-white/50">{a.svc}</span>
                <span className={`text-right font-mono text-[10.5px] ${riskTone(a.risk)}`}>{a.risk}</span>
                <span className="text-right font-mono text-[10.5px] text-white/50">{a.port}</span>
              </li>
            ))}
          </ul>

          <div className="border-t border-white/10 px-4 py-3">
            <div className="text-[10.5px] uppercase tracking-[0.06em] text-white/55">latest findings</div>
            <ul className="mt-2 space-y-2">
              {FINDINGS.map((f) => (
                <li key={f.text} className="flex items-start gap-2">
                  <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-semibold uppercase leading-tight ${f.tone}`}>
                    {f.sev}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11.5px] leading-snug text-white/75">{f.text}</span>
                    <span className="mt-0.5 block font-mono text-[10px] text-white/50">{f.host}</span>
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
