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
    <div className="overflow-hidden rounded-[4px] border border-line bg-panel">
      <div className="grid lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        {/* the finding */}
        <div className="border-b border-line p-5 lg:border-b-0 lg:border-r">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-[#8A5A12]/8 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8A5A12]">
              Medium
            </span>
            <span className="text-[12px] text-muted">Confidence: high</span>
          </div>
          <h3 className="mt-3 text-[15px] font-semibold leading-snug text-heading">
            HSTS not sent on the apex host
          </h3>
          <p className="mt-2 text-[13.5px] leading-[1.65] text-body">
            The 200 response for <span className="font-mono text-[12.5px] text-heading">/</span> carries
            no <span className="font-mono text-[12.5px] text-heading">Strict-Transport-Security</span>.
            The same header set appears on the control request, so this is not a per-route behaviour.
          </p>
          <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-[12.5px]">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Asset</dt>
              <dd className="font-mono text-heading">acme-corp.com:443</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Category</dt>
              <dd className="font-mono text-heading">transport_security</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Observed</dt>
              <dd className="font-mono text-heading">header absent</dd>
            </div>
          </dl>
        </div>

        {/* the observation */}
        <div className="bg-[#12161A]">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
            <span className="text-[11.5px] font-medium uppercase tracking-[0.08em] text-white/65">
              Observation
            </span>
            <span className="font-mono text-[11px] text-white/55">2026-11-28 09:14:07Z</span>
          </div>

          <div className="px-4 py-3">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white/55">request</div>
            <div className="mt-1.5 space-y-0.5">
              {REQUEST.map((l) => (
                <div key={l} className="font-mono text-[11.5px] leading-[1.7] text-[#C7CDD4]">
                  {l}
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-white/10 px-4 py-3">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white/55">response</div>
            <div className="mt-1.5">
              {RESPONSE.map((r) => (
                <div
                  key={r.line}
                  className={
                    r.highlight
                      ? 'relative bg-[#DDB271]/12 py-0.5 pl-2.5 font-mono text-[11.5px] leading-[1.7] text-[#E9C88F]'
                      : 'py-0.5 font-mono text-[11.5px] leading-[1.7] text-[#C7CDD4]'
                  }
                >
                  {r.highlight && (
                    <span aria-hidden className="absolute left-0 top-0 h-full w-[2px] bg-[#DDB271]" />
                  )}
                  {r.line}
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-white/10 px-4 py-2.5 text-[11.5px] text-white/65">
            Control request → identical header set → finding kept
          </div>
        </div>
      </div>
    </div>
  );
}
