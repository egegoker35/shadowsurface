'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

/**
 * Change report: what appeared, what disappeared and what was fixed between two scans.
 * Printable, because it is the monthly deliverable for a monitoring engagement.
 */

const SEVERITY_STYLE: Record<string, string> = {
  critical: 'bg-sev-critical/12 text-sev-critical border-sev-critical/35',
  high: 'bg-sev-high/12 text-sev-high border-sev-high/35',
  medium: 'bg-sev-medium/12 text-sev-medium border-sev-medium/35',
  low: 'bg-info/12 text-info border-info/35',
  info: 'bg-panelAlt text-body border-lineStrong',
};

function Severity({ value }: { value: string }) {
  return (
    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide border ${SEVERITY_STYLE[value] || SEVERITY_STYLE.info}`}>
      {value}
    </span>
  );
}

function Card({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <div className="bg-panel border border-line rounded-xl p-5">
      <div className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</div>
      <div className={`text-3xl font-extrabold mt-1 ${tone || 'text-heading'}`}>{value}</div>
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  if (count === 0) return null;
  return (
    <section className="mb-8 break-inside-avoid">
      <h2 className="text-sm font-bold uppercase tracking-wider text-muted mb-3">
        {title} <span className="text-subtle font-semibold">({count})</span>
      </h2>
      <div className="border border-line rounded-xl overflow-hidden bg-panel">{children}</div>
    </section>
  );
}

export default function ChangesPage() {
  const params = useParams();
  const id = params?.id as string;
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_token') : null;

  useEffect(() => {
    if (!id || !token) return;
    (async () => {
      try {
        const res = await fetch(`/api/scans/${id}/diff`, { headers: { Authorization: `Bearer ${token}` } });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) setError(d.error || 'Could not load the comparison.');
        else setData(d);
      } catch {
        setError('Could not load the comparison.');
      } finally {
        setLoading(false);
      }
    })();
  }, [id, token]);

  if (loading) return <div className="min-h-screen flex items-center justify-center text-subtle">Loading comparison...</div>;
  if (error) return <div className="min-h-screen flex items-center justify-center text-danger">{error}</div>;
  if (!data) return null;

  const s = data.summary || {};
  const riskDelta = (s.riskAfter ?? 0) - (s.riskBefore ?? 0);

  return (
    <div className="report-doc min-h-screen bg-canvas text-body">
      <div className="no-print mx-auto flex max-w-5xl justify-end gap-2 px-8 pt-6 md:px-12">
        <button onClick={() => window.history.back()} className="rounded-[4px] border border-lineStrong bg-panel px-4 py-2 text-sm font-semibold text-body transition-colors hover:border-brandLight/60 hover:text-heading">
          Back
        </button>
        <button onClick={() => window.print()} className="rounded-[4px] bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110">
          Download PDF
        </button>
      </div>

      <div className="mx-auto max-w-5xl px-8 pb-12 pt-4 md:px-12">
        <div className="border-b border-lineStrong pb-6 mb-8">
          <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.12em] text-brandLight">Change report</div>
          <h1 className="font-serif text-[2rem] leading-none tracking-[-0.02em] text-heading">What changed between two scans</h1>
          <p className="text-sm text-muted mt-1">
            {data.current?.target} &bull; what changed between two scans
          </p>
          <p className="text-xs text-subtle mt-1">
            Prepared by {process.env.NEXT_PUBLIC_OPERATOR_NAME || 'ShadowSurface Security'}
          </p>
        </div>

        {!data.baseline ? (
          <div className="border border-line rounded-xl p-8 text-center">
            <p className="text-body font-semibold">No earlier scan to compare against.</p>
            <p className="text-sm text-muted mt-2">{data.message}</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
              <div className="border border-line rounded-xl p-5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted">Baseline scan</div>
                <div className="text-sm font-semibold mt-1">{new Date(data.previous.createdAt).toLocaleString()}</div>
                <div className="text-xs text-muted mt-1">Average asset risk {data.previous.risk}</div>
              </div>
              <div className="border border-line rounded-xl p-5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted">Current scan</div>
                <div className="text-sm font-semibold mt-1">{new Date(data.current.createdAt).toLocaleString()}</div>
                <div className="text-xs text-muted mt-1">Average asset risk {data.current.risk}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              <Card label="New assets" value={s.newAssets} tone={s.newAssets > 0 ? 'text-sev-high' : 'text-sev-low'} />
              <Card label="New findings" value={s.newFindings} tone={s.newFindings > 0 ? 'text-sev-critical' : 'text-sev-low'} />
              <Card label="Resolved findings" value={s.resolvedFindings} tone="text-sev-low" />
              <Card label="New CVEs" value={s.newCves} tone={s.newCves > 0 ? 'text-sev-high' : 'text-sev-low'} />
            </div>

            <div className="border border-line rounded-xl p-5 mb-8">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted">Asset risk change</div>
              <div className={`text-2xl font-extrabold mt-1 ${riskDelta > 0 ? 'text-sev-critical' : riskDelta < 0 ? 'text-sev-low' : 'text-heading'}`}>
                {riskDelta > 0 ? `+${riskDelta}` : riskDelta} <span className="text-sm font-semibold text-muted">points on average</span>
              </div>
              <p className="text-xs text-muted mt-1">
                {s.removedAssets} asset(s) disappeared since the baseline, {s.resolvedCves} CVE association(s) cleared.
                {s.newCloud > 0 ? ` ${s.newCloud} new cloud resource(s) appeared.` : ''}
              </p>
            </div>

            <Section title="New findings" count={s.newFindings}>
              <table className="w-full text-sm">
                <thead className="bg-panelAlt text-[11px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="text-left px-4 py-2 font-semibold">Severity</th>
                    <th className="text-left px-4 py-2 font-semibold">Asset</th>
                    <th className="text-left px-4 py-2 font-semibold">Finding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.newFindings.map((f: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2 align-top"><Severity value={f.severity} /></td>
                      <td className="px-4 py-2 align-top font-mono text-xs">{f.asset}:{f.port}</td>
                      <td className="px-4 py-2 align-top text-body">{f.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>

            <Section title="Resolved findings" count={s.resolvedFindings}>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-line">
                  {data.resolvedFindings.map((f: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2 align-top"><Severity value={f.severity} /></td>
                      <td className="px-4 py-2 align-top font-mono text-xs">{f.asset}:{f.port}</td>
                      <td className="px-4 py-2 align-top text-body">{f.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>

            <Section title="New assets" count={s.newAssets}>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-line">
                  {data.newAssets.map((a: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2 font-mono text-xs">{a.subdomain}:{a.port}</td>
                      <td className="px-4 py-2 text-muted">risk {a.riskScore}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>

            <Section title="New CVEs" count={s.newCves}>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-line">
                  {data.newCves.map((c: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2 font-mono text-xs">{c.cve}</td>
                      <td className="px-4 py-2 text-muted">{c.asset}:{c.port}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>

            <Section title="Removed assets" count={s.removedAssets}>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-line">
                  {data.removedAssets.map((a: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2 font-mono text-xs">{a.subdomain}:{a.port}</td>
                      <td className="px-4 py-2 text-muted">was risk {a.riskScore}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>

            <Section title="New cloud resources" count={s.newCloud}>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-line">
                  {data.newCloud.map((c: any, i: number) => (
                    <tr key={i}>
                      <td className="px-4 py-2"><Severity value={c.severity} /></td>
                      <td className="px-4 py-2 font-mono text-xs">{c.resourceId}</td>
                      <td className="px-4 py-2 text-muted">{c.serviceType}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>

            <p className="text-xs text-muted border-t border-line pt-4 mt-4">
              This report lists only differences between the two scans shown above. Findings that
              were present in both scans are unchanged and are listed in the full report.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
