'use client';
import { useEffect } from 'react';

const SeverityBadge = ({ severity }: { severity: string }) => {
  const colors: Record<string, string> = {
    critical: 'bg-sev-critical/20 text-sev-critical border-sev-critical/35',
    high: 'bg-sev-high/20 text-sev-high border-sev-high/35',
    medium: 'bg-sev-medium/20 text-sev-medium border-sev-medium/35',
    low: 'bg-info/20 text-info border-info/35',
    info: 'bg-panelAlt text-body border-line',
  };
  return <span className={`px-2 py-1 rounded-md text-xs font-semibold uppercase tracking-wide border ${colors[severity] || colors.info}`}>{severity}</span>;
};

const RiskBadge = ({ score }: { score: number }) => {
  if (score >= 70) return <span className="px-2 py-1 rounded-md text-xs font-bold bg-sev-critical/20 text-sev-critical border border-sev-critical/35">{score}</span>;
  if (score >= 40) return <span className="px-2 py-1 rounded-md text-xs font-bold bg-sev-high/20 text-sev-high border border-sev-high/35">{score}</span>;
  return <span className="px-2 py-1 rounded-md text-xs font-bold bg-brand/10 text-brand border border-brand/35">{score}</span>;
};

export default function ScanDetailModal({ scan, onClose }: { scan: any; onClose: () => void }) {
  // Escape closes the panel and the list behind it stops scrolling while it is open.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  if (!scan) return null;

  const exec = scan.executiveSummary || {};
  const stats = scan.statistics || {};
  const assets = scan.assets || [];
  const cloudAssets = scan.cloudAssets || [];
  const allFindings = assets.flatMap((a: any) => (a.findings || []).map((f: any) => ({ ...f, asset: a.subdomain || a.ip, port: a.port })));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="bg-canvas border border-line rounded-lg w-full max-w-5xl max-h-[90vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="p-6 border-b border-line flex justify-between items-start">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h2 className="text-2xl font-bold">{scan.target}</h2>
              <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${exec.overallRisk === 'CRITICAL' ? 'bg-sev-critical/20 text-sev-critical border border-sev-critical/35' : exec.overallRisk === 'HIGH' ? 'bg-sev-high/20 text-sev-high border border-sev-high/35' : exec.overallRisk === 'MEDIUM' ? 'bg-sev-medium/20 text-sev-medium border border-sev-medium/35' : (exec.overallRisk === 'LOW' || exec.overallRisk === 'INFO') ? 'bg-brand/25 text-brand border border-brand/35' : 'bg-panelAlt text-body border border-lineStrong'}`}>
                {exec.overallRisk || 'INCONCLUSIVE'} RISK
              </span>
            </div>
            <p className="text-sm text-subtle">{scan.createdBy?.email} — {new Date(scan.createdAt).toLocaleString()}</p>
          </div>
          <button onClick={onClose} className="text-subtle hover:text-heading text-2xl leading-none">&times;</button>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: 'Subdomains', value: stats.totalSubdomains || 0 },
              { label: 'Assets', value: stats.totalAssets || 0 },
              { label: 'Cloud Issues', value: stats.totalCloudAssets || 0 },
              { label: 'Critical/High', value: stats.highRiskCount || 0, color: 'text-sev-critical' },
              { label: 'Duration', value: `${Math.round(scan.durationSeconds || 0)}s` },
            ].map((s) => (
              <div key={s.label} className="bg-panel border border-line rounded-lg p-4">
                <div className="text-xs text-muted uppercase tracking-wider">{s.label}</div>
                <div className={`text-xl font-bold mt-1 ${s.color || 'text-heading'}`}>{s.value}</div>
              </div>
            ))}
          </div>

          {allFindings.length > 0 && (
            <div className="bg-panel border border-line rounded-lg p-5">
              <h3 className="text-sm font-semibold mb-3 text-sev-critical">Findings ({allFindings.length})</h3>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {allFindings.map((f: any, i: number) => (
                  <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-canvas/50 border border-line">
                    <SeverityBadge severity={f.severity} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium">{f.type?.replace(/_/g, ' ')?.replace(/\b\w/g, (l: string) => l.toUpperCase())}</div>
                      <div className="text-xs text-subtle mt-0.5">{f.description}</div>
                    </div>
                    <div className="text-xs text-muted shrink-0">{f.asset}:{f.port}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {exec.recommendations?.length > 0 && (
            <div className="bg-panel border border-line rounded-lg p-5">
              <h3 className="text-sm font-semibold mb-3 text-brand">Recommendations</h3>
              <div className="space-y-2">
                {exec.recommendations.map((r: string, i: number) => (
                  <div key={i} className="flex items-start gap-3 p-2 rounded-lg bg-canvas/50">
                    <div className="w-5 h-5 rounded-full bg-brand/10 text-brand flex items-center justify-center text-xs font-bold shrink-0">{i + 1}</div>
                    <p className="text-sm text-body">{r}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {assets.length > 0 && (
            <div className="bg-panel border border-line rounded-lg p-5">
              <h3 className="text-sm font-semibold mb-3">Assets ({assets.length})</h3>
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-muted uppercase border-b border-line">
                      <th className="pb-2">Subdomain</th><th className="pb-2">IP</th><th className="pb-2">Port</th><th className="pb-2">Service</th><th className="pb-2">Tech</th><th className="pb-2">WAF</th><th className="pb-2">CVEs</th><th className="pb-2 text-right">Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {assets.map((a: any) => (
                      <tr key={a.id} className="hover:bg-panelAlt/30">
                        <td className="py-2 font-medium text-heading">{a.subdomain || '-'}</td>
                        <td className="py-2 text-subtle font-mono">{a.ip}</td>
                        <td className="py-2"><span className="px-1.5 py-0.5 rounded bg-panelAlt text-body">{a.port}</span></td>
                        <td className="py-2 text-body">{a.service || '-'}</td>
                        <td className="py-2 text-body">{a.technology ? `${a.technology} ${a.version || ''}` : '-'}</td>
                        <td className="py-2">{a.waf ? <span className="px-1.5 py-0.5 rounded bg-info/20 text-info text-xs border border-info/35">{a.waf}</span> : '-'}</td>
                        <td className="py-2">
                          {a.cves?.length > 0 ? a.cves.map((cve: string) => <span key={cve} className="inline-block px-1.5 py-0.5 rounded bg-sev-critical/20 text-sev-critical text-xs border border-sev-critical/35 mr-1">{cve}</span>) : '-'}
                        </td>
                        <td className="py-2 text-right"><RiskBadge score={a.riskScore || 0} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {cloudAssets.length > 0 && (
            <div className="bg-panel border border-line rounded-lg p-5">
              <h3 className="text-sm font-semibold mb-3 text-warn">Cloud Misconfigurations ({cloudAssets.length})</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-muted uppercase border-b border-line">
                      <th className="pb-2">Provider</th><th className="pb-2">Resource</th><th className="pb-2">Type</th><th className="pb-2">Severity</th><th className="pb-2">Permissions</th><th className="pb-2">URL</th><th className="pb-2 text-right">Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {cloudAssets.map((c: any, i: number) => (
                      <tr key={i} className="hover:bg-panelAlt/30">
                        <td className="py-2"><span className="px-1.5 py-0.5 rounded bg-panelAlt text-body font-bold">{c.provider}</span></td>
                        <td className="py-2 font-medium text-heading">{c.resourceId}</td>
                        <td className="py-2 text-body">{c.serviceType}</td>
                        <td className="py-2"><SeverityBadge severity={c.severity} /></td>
                        <td className="py-2 text-subtle">{Array.isArray(c.permissions) ? c.permissions.join(', ') : c.permissions || '-'}</td>
                        <td className="py-2">
                          {c.url ? <a href={c.url} target="_blank" rel="noreferrer" className="text-brand hover:underline truncate max-w-[200px] inline-block">{c.url}</a> : '-'}
                        </td>
                        <td className="py-2 text-right"><RiskBadge score={c.riskScore || 0} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
