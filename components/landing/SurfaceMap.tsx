const HOSTS = [
  { host: 'api.example.com', service: 'HTTPS', tone: 'critical', y: 42 },
  { host: 'dev.example.com', service: 'Jenkins', tone: 'high', y: 100 },
  { host: 'mail.example.com', service: 'SMTP', tone: 'medium', y: 158 },
  { host: 'vpn.example.com', service: 'SSL-VPN', tone: 'none', y: 216 },
  { host: 'cdn.example.com', service: 'HTTPS', tone: 'low', y: 274 },
  { host: 'admin.example.com', service: 'HTTPS', tone: 'high', y: 332 },
] as const;

const TONE: Record<string, string> = {
  critical: 'fill-sev-critical',
  high: 'fill-sev-high',
  medium: 'fill-sev-medium',
  low: 'fill-sev-low',
  none: 'fill-lineStrong',
};

/**
 * The map is drawn, not screenshotted: it shows the shape of the problem — one apex, the hosts
 * underneath it, the service answering on each — instead of pretending to be a console capture.
 * Geometry is a dendrogram so the hierarchy stays readable at small sizes.
 */
export default function SurfaceMap() {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel shadow-frame">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <span className="flex items-center gap-2 text-[11.5px] font-medium text-body">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand" />
          Surface map
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-subtle">example output</span>
      </div>

      <div className="px-4 pb-2 pt-4">
        <svg
          viewBox="0 0 440 372"
          role="img"
          aria-label="Example surface map: the apex example.com branching to six hosts, each labelled with the service answering on it and a severity marker"
          className="h-auto w-full"
        >
          {/* trunk and connectors sit under the nodes */}
          <g fill="none">
            <path d="M18 186 H150" className="stroke-line" strokeWidth="1" />
            <path d="M150 42 V332" className="stroke-line" strokeWidth="1" />
            {HOSTS.map((h) => (
              <path key={h.host} d={`M150 ${h.y} H158`} className="stroke-lineStrong" strokeWidth="1" />
            ))}
          </g>

          {/* apex */}
          <circle cx="12" cy="186" r="5" className="fill-brand" />
          <circle cx="12" cy="186" r="9.5" className="fill-brand/[0.14]" />
          <text x="28" y="182" className="fill-heading" fontSize="13" fontWeight="600">
            example.com
          </text>
          <text x="28" y="198" className="fill-subtle" fontSize="9.5" letterSpacing="0.1em">
            APEX
          </text>

          {HOSTS.map((h) => (
            <g key={h.host}>
              <circle cx="160" cy={h.y} r="3.6" className={TONE[h.tone]} />
              <text x="174" y={h.y + 4.5} className="fill-body" fontSize="12.5" fontFamily="var(--font-mono)">
                {h.host}
              </text>
              <text
                x="428"
                y={h.y + 4}
                textAnchor="end"
                className="fill-subtle"
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                letterSpacing="0.04em"
              >
                {h.service}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5">
        <span className="flex items-center gap-3.5 text-[10.5px] text-muted">
          {[
            { label: 'Critical', dot: 'bg-sev-critical' },
            { label: 'High', dot: 'bg-sev-high' },
            { label: 'Medium', dot: 'bg-sev-medium' },
            { label: 'Low', dot: 'bg-sev-low' },
          ].map((s) => (
            <span key={s.label} className="flex items-center gap-1.5">
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
              {s.label}
            </span>
          ))}
        </span>
        <span className="font-mono text-[10px] text-subtle">6 hosts · 14 ports</span>
      </div>
    </div>
  );
}
