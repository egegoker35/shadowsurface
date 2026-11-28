const REQUEST = ['GET / HTTP/2', 'Host: acme-corp.com', 'Accept: text/html,*/*'];

const RESPONSE = [
  { line: 'HTTP/2 200', highlight: false },
  { line: 'server: nginx', highlight: false },
  { line: 'content-type: text/html; charset=utf-8', highlight: false },
  { line: 'cache-control: no-store', highlight: false },
  { line: 'strict-transport-security: absent', highlight: true },
];

export default function EvidencePanel() {
  return (
    <div className="overflow-hidden rounded-[6px] border border-line bg-panel shadow-[0_1px_0_rgba(255,255,255,0.04)_inset,0_30px_80px_-40px_rgba(0,0,0,0.9)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-2.5">
        <span className="flex items-center gap-2.5">
          <span className="rounded-[3px] border border-sev-medium/35 bg-sev-medium/10 px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-sev-medium">
            Medium
          </span>
          <span className="text-[11.5px] text-subtle">confidence: high</span>
        </span>
        <span className="font-mono text-[10.5px] text-subtle">run 4f2a · finding 3 of 9</span>
      </div>

      <div className="px-5 pb-4 pt-4">
        <h3 className="text-[16px] font-semibold leading-snug text-heading">
          HSTS not sent on the apex host
        </h3>
        <p className="mt-1.5 max-w-[62ch] text-[14px] leading-[1.65] text-body">
          The 200 response for <span className="font-mono text-[13px] text-heading">/</span> carries no{' '}
          <span className="font-mono text-[13px] text-heading">Strict-Transport-Security</span>. The
          control request returns the same header set, so this is the host, not one route.
        </p>
      </div>

      <dl className="grid grid-cols-1 gap-px border-y border-line bg-line sm:grid-cols-3">
        {[
          { k: 'Asset', v: 'acme-corp.com:443' },
          { k: 'Category', v: 'transport_security' },
          { k: 'Observed', v: 'header absent' },
        ].map((d) => (
          <div key={d.k} className="bg-panel px-5 py-2.5">
            <dt className="text-[10px] uppercase tracking-[0.09em] text-subtle">{d.k}</dt>
            <dd className="mt-0.5 font-mono text-[12px] text-heading">{d.v}</dd>
          </div>
        ))}
      </dl>

      {/* the observation — one shade deeper than the card, so it reads as an embedded terminal */}
      <div className="bg-canvas">
        <div className="grid md:grid-cols-2">
          <div className="border-b border-line px-5 py-3 md:border-b-0 md:border-r">
            <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-subtle">request</div>
            <div className="mt-1.5 space-y-0.5">
              {REQUEST.map((l) => (
                <div key={l} className="font-mono text-[11.5px] leading-[1.75] text-body">
                  {l}
                </div>
              ))}
            </div>
          </div>
          <div className="px-5 py-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-subtle">response</div>
            <div className="mt-1.5">
              {RESPONSE.map((r) => (
                <div
                  key={r.line}
                  className={
                    r.highlight
                      ? 'relative bg-sev-medium/10 py-0.5 pl-2.5 font-mono text-[11.5px] leading-[1.75] text-sev-medium'
                      : 'py-0.5 font-mono text-[11.5px] leading-[1.75] text-body'
                  }
                >
                  {r.highlight && <span aria-hidden className="absolute left-0 top-0 h-full w-[2px] bg-sev-medium" />}
                  {r.line}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-2">
          <span className="text-[11.5px] text-muted">Control request → identical header set → finding kept</span>
          <span className="font-mono text-[10.5px] text-subtle">2026-11-28 09:14:07Z</span>
        </div>
      </div>
    </div>
  );
}
