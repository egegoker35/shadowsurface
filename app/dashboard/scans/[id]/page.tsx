'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { authFetch } from '@/lib/session';

const SeverityBadge = ({ severity }: { severity: string }) => {
  const colors: Record<string, string> = {
    critical: 'bg-sev-critical/20 text-sev-critical border-sev-critical/35',
    high: 'bg-sev-high/20 text-sev-high border-sev-high/35',
    medium: 'bg-sev-medium/20 text-sev-medium border-sev-medium/35',
    low: 'bg-info/20 text-info border-info/35',
    info: 'bg-panelAlt text-body border-line',
  };
  return <span className={`px-2.5 py-1 rounded-md text-xs font-semibold uppercase tracking-wide border ${colors[severity] || colors.info}`}>{severity}</span>;
};

const RiskBadge = ({ score }: { score: number }) => {
  if (score >= 70) return <span className="px-2 py-1 rounded-md text-xs font-bold bg-sev-critical/20 text-sev-critical border border-sev-critical/35">{score}</span>;
  if (score >= 40) return <span className="px-2 py-1 rounded-md text-xs font-bold bg-sev-high/20 text-sev-high border border-sev-high/35">{score}</span>;
  return <span className="px-2 py-1 rounded-md text-xs font-bold bg-brand/10 text-brand border border-brand/35">{score}</span>;
};

export default function ScanDetailPage() {
  const { id } = useParams();
  const [scan, setScan] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_token') : null;

  useEffect(() => {
    if (!id || !token) return;
    let active = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    const fetchScan = async () => {
      try {
        const res = await authFetch(`/api/scans/${id}`, { headers: { } });
        if (!res.ok) { setLoading(false); return; }
        const d = await res.json();
        if (!active) return;
        setScan(d.scan);
        setLoading(false);
        // Final state: stop polling. Running/pending: keep polling every 10s
        // so the page genuinely updates automatically.
        if (!['running', 'pending'].includes(d.scan?.status) && timer) {
          clearInterval(timer);
          timer = null;
        }
      } catch { setLoading(false); }
    };
    fetchScan();
    timer = setInterval(fetchScan, 10000);
    return () => { active = false; if (timer) clearInterval(timer); };
  }, [id, token]);

  const exportJSON = () => {
    if (!scan) return;
    const blob = new Blob([JSON.stringify(scan, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shadowsurface-report-${scan.target}-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openReport = () => {
    if (!scan) return;
    window.open(`/dashboard/scans/${scan.id}/report`, '_blank');
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center text-subtle">Loading report...</div>;
  if (!scan) return <div className="min-h-screen flex items-center justify-center text-sev-critical">Report not found.</div>;

  const exec = scan.executiveSummary || {};
  const stats = scan.statistics || {};
  const durationVal = typeof scan.durationSeconds === 'number' && !isNaN(scan.durationSeconds) ? scan.durationSeconds : 0;
  const portFindings = (scan.assets || []).flatMap((a: any) => (a.findings || []).map((f: any) => ({ ...f, asset: a.subdomain, port: a.port })));
  const webVulns = (scan.assets || []).flatMap((a: any) => (a.webVulns || []).map((w: any) => ({ ...w, asset: a.subdomain, port: a.port, source: 'web' })));
  const allFindings = [...portFindings, ...webVulns];
  const criticalFindings = allFindings.filter((f: any) => f.severity === 'critical');
  const highFindings = allFindings.filter((f: any) => f.severity === 'high');
  const mediumFindings = allFindings.filter((f: any) => f.severity === 'medium');
  const lowFindings = allFindings.filter((f: any) => f.severity === 'low');
  // The card is labelled Critical/High, so it counts critical and high findings. It used to read
  // stats.highRiskCount, which counts assets scoring 70-85 — a scan with six high findings and
  // no asset above 70 showed "Critical/High 0" next to a chart listing High (6).
  const criticalHighCount = criticalFindings.length + highFindings.length;

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-3xl font-bold">Security Assessment Report</h1>
            <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${exec.overallRisk === 'CRITICAL' ? 'bg-sev-critical/20 text-sev-critical border border-sev-critical/35' : exec.overallRisk === 'HIGH' ? 'bg-sev-high/20 text-sev-high border border-sev-high/35' : exec.overallRisk === 'MEDIUM' ? 'bg-sev-medium/20 text-sev-medium border border-sev-medium/35' : exec.overallRisk === 'INCONCLUSIVE' ? 'bg-panelAlt/60 text-body border border-lineStrong' : 'bg-brand/20 text-brand border border-brand/35'}`}>
              {exec.overallRisk || 'UNKNOWN'} RISK
            </span>
          </div>
          <p className="text-subtle">Target: <span className="text-heading font-semibold">{scan.target}</span> · {new Date(scan.createdAt).toLocaleString()} · {scan.status === 'running' || scan.status === 'pending' ? 'In progress' : durationVal > 0 ? `${durationVal.toFixed(1)}s` : 'Completed'}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportJSON} className="px-4 py-2 rounded-lg bg-panelAlt hover:bg-panelAlt border border-line text-sm font-medium transition-colors flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
            Export JSON
          </button>
          <button onClick={openReport} className="px-4 py-2 rounded-lg bg-brand/10 hover:bg-brand/20 border border-brand/35 text-brand text-sm font-medium transition-colors flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
            View Report
          </button>
          <button onClick={() => window.open(`/dashboard/scans/${scan.id}/changes`, '_blank')} className="px-4 py-2 rounded-lg bg-info/20 hover:bg-info/20 border border-info/35 text-info text-sm font-medium transition-colors flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h8m-8 4h8m-8 4h5" /></svg>
            Changes
          </button>
        </div>
      </div>

      {/* Executive Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <div className="bg-panel border border-line rounded-xl p-5">
          <div className="text-subtle text-xs uppercase tracking-wider mb-1">Subdomains</div>
          <div className="text-2xl font-bold">{stats.totalSubdomains || 0}</div>
        </div>
        <div className="bg-panel border border-line rounded-xl p-5">
          <div className="text-subtle text-xs uppercase tracking-wider mb-1">Assets</div>
          <div className="text-2xl font-bold">{stats.totalAssets || 0}</div>
        </div>
        <div className="bg-panel border border-line rounded-xl p-5">
          <div className="text-subtle text-xs uppercase tracking-wider mb-1">Cloud Issues</div>
          <div className="text-2xl font-bold">{stats.totalCloudAssets || 0}</div>
        </div>
        <div className="bg-sev-critical/20 border border-sev-critical/35 rounded-xl p-5">
          <div className="text-sev-critical text-xs uppercase tracking-wider mb-1">Critical/High</div>
          <div className="text-2xl font-bold text-sev-critical">{criticalHighCount}</div>
        </div>
        <div className="bg-panel border border-line rounded-xl p-5">
          <div className="text-subtle text-xs uppercase tracking-wider mb-1">Duration</div>
          <div className="text-2xl font-bold">{durationVal > 0 ? `${durationVal.toFixed(1)}s` : '-'}</div>
        </div>
      </div>

      {/* Risk Distribution Bar */}
      {(criticalFindings.length > 0 || highFindings.length > 0 || mediumFindings.length > 0 || lowFindings.length > 0) && (
        <div className="bg-panel border border-line rounded-xl p-6 mb-8">
          <h2 className="text-lg font-semibold mb-4">Findings Distribution</h2>
          <div className="flex h-8 rounded-lg overflow-hidden">
            {criticalFindings.length > 0 && <div style={{ width: `${(criticalFindings.length / allFindings.length) * 100}%` }} className="bg-sev-critical" title={`Critical: ${criticalFindings.length}`}></div>}
            {highFindings.length > 0 && <div style={{ width: `${(highFindings.length / allFindings.length) * 100}%` }} className="bg-sev-high" title={`High: ${highFindings.length}`}></div>}
            {mediumFindings.length > 0 && <div style={{ width: `${(mediumFindings.length / allFindings.length) * 100}%` }} className="bg-sev-medium" title={`Medium: ${mediumFindings.length}`}></div>}
            {lowFindings.length > 0 && <div style={{ width: `${(lowFindings.length / allFindings.length) * 100}%` }} className="bg-info" title={`Low: ${lowFindings.length}`}></div>}
          </div>
          <div className="flex gap-4 mt-3 text-xs">
            {criticalFindings.length > 0 && <div className="flex items-center gap-1"><div className="w-3 h-3 bg-sev-critical rounded"></div><span className="text-body">Critical ({criticalFindings.length})</span></div>}
            {highFindings.length > 0 && <div className="flex items-center gap-1"><div className="w-3 h-3 bg-sev-high rounded"></div><span className="text-body">High ({highFindings.length})</span></div>}
            {mediumFindings.length > 0 && <div className="flex items-center gap-1"><div className="w-3 h-3 bg-sev-medium rounded"></div><span className="text-body">Medium ({mediumFindings.length})</span></div>}
            {lowFindings.length > 0 && <div className="flex items-center gap-1"><div className="w-3 h-3 bg-info rounded"></div><span className="text-body">Low ({lowFindings.length})</span></div>}
          </div>
        </div>
      )}

      {/* Findings */}
      {allFindings.length > 0 && (
        <div className="bg-panel border border-line rounded-xl p-6 mb-8">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <svg className="w-5 h-5 text-sev-critical" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
            Security Findings ({allFindings.length})
          </h2>
          <div className="space-y-2">
            {allFindings.map((f: any, i: number) => (
              <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-canvas/50 border border-line hover:border-line transition-colors">
                <SeverityBadge severity={f.severity} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-heading">{f.type.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase())}</div>
                  <div className="text-sm text-subtle mt-0.5">{f.description}</div>
                </div>
                <div className="text-xs text-muted shrink-0">{f.asset}:{f.port}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommendations */}
      {exec.recommendations?.length > 0 && (
        <div className="bg-panel border border-line rounded-xl p-6 mb-8">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <svg className="w-5 h-5 text-brand" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            Recommendations
          </h2>
          <div className="grid md:grid-cols-2 gap-3">
            {exec.recommendations.map((r: string, i: number) => (
              <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-canvas/50 border border-line">
                <div className="w-6 h-6 rounded-full bg-brand/10 text-brand flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">{i + 1}</div>
                <p className="text-sm text-body">{r}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Assets Table */}
      {scan.assets?.length > 0 && (
        <div className="bg-panel border border-line rounded-xl p-6 mb-8">
          <h2 className="text-lg font-semibold mb-4">Discovered Assets ({scan.assets.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted uppercase tracking-wider border-b border-line">
                  <th className="pb-3 font-medium">Subdomain</th>
                  <th className="pb-3 font-medium">IP</th>
                  <th className="pb-3 font-medium">Port</th>
                  <th className="pb-3 font-medium">Service</th>
                  <th className="pb-3 font-medium">Technology</th>
                  <th className="pb-3 font-medium">WAF/CDN</th>
                  <th className="pb-3 font-medium">CVEs</th>
                  <th className="pb-3 font-medium text-right">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {scan.assets.map((a: any) => (
                  <tr key={a.id} className="hover:bg-panelAlt/30 transition-colors">
                    <td className="py-3 font-medium text-heading">{a.subdomain}</td>
                    <td className="py-3 text-subtle font-mono text-xs">{a.ip}</td>
                    <td className="py-3"><span className="px-2 py-0.5 rounded bg-panelAlt text-body text-xs">{a.port}</span></td>
                    <td className="py-3 text-body">{a.service || '-'}</td>
                    <td className="py-3">
                      {a.technology ? (
                        <span className="text-body">{a.technology} <span className="text-muted">{a.version}</span></span>
                      ) : '-'}
                    </td>
                    <td className="py-3">{a.waf ? <span className="px-2 py-0.5 rounded bg-info/20 text-info text-xs border border-info/35">{a.waf}</span> : '-'}</td>
                    <td className="py-3">
                      {a.cves?.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {a.cves.map((cve: string) => (
                            <a key={cve} href={`https://nvd.nist.gov/vuln/detail/${cve}`} target="_blank" rel="noreferrer" className="px-1.5 py-0.5 rounded bg-sev-critical/20 text-sev-critical text-xs border border-sev-critical/35 hover:bg-sev-critical/20 transition-colors">{cve}</a>
                          ))}
                        </div>
                      ) : '-'}
                    </td>
                    <td className="py-3 text-right"><RiskBadge score={a.riskScore} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SSL Certificates */}
      {scan.assets?.some((a: any) => a.sslInfo) && (
        <div className="bg-panel border border-line rounded-xl p-6 mb-8">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <svg className="w-5 h-5 text-info" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
            SSL Certificates
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted uppercase tracking-wider border-b border-line">
                  <th className="pb-3 font-medium">Subdomain</th>
                  <th className="pb-3 font-medium">Subject</th>
                  <th className="pb-3 font-medium">Issuer</th>
                  <th className="pb-3 font-medium">Valid From</th>
                  <th className="pb-3 font-medium">Valid To</th>
                  <th className="pb-3 font-medium">Days Left</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {scan.assets.filter((a: any) => a.sslInfo).map((a: any) => (
                  <tr key={a.id} className="hover:bg-panelAlt/30">
                    <td className="py-3 font-medium text-heading">{a.subdomain}</td>
                    <td className="py-3 text-body">{a.sslInfo.subject || '-'}</td>
                    <td className="py-3 text-subtle">{a.sslInfo.issuer || '-'}</td>
                    <td className="py-3 text-subtle text-xs">{a.sslInfo.validFrom ? new Date(a.sslInfo.validFrom).toLocaleDateString() : '-'}</td>
                    <td className="py-3 text-subtle text-xs">{a.sslInfo.validTo ? new Date(a.sslInfo.validTo).toLocaleDateString() : '-'}</td>
                    <td className="py-3">
                      {a.sslInfo.daysRemaining !== undefined ? (
                        <span className={`px-2 py-0.5 rounded text-xs font-bold ${a.sslInfo.daysRemaining < 7 ? 'bg-sev-critical/20 text-sev-critical' : a.sslInfo.daysRemaining < 30 ? 'bg-sev-high/20 text-sev-high' : 'bg-brand/10 text-brand'}`}>
                          {a.sslInfo.daysRemaining} days
                        </span>
                      ) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Cloud Assets */}
      {scan.cloudAssets?.length > 0 && (
        <div className="bg-panel border border-line rounded-xl p-6 mb-8">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <svg className="w-5 h-5 text-info" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z" /></svg>
            Cloud Misconfigurations ({scan.cloudAssets.length})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted uppercase tracking-wider border-b border-line">
                  <th className="pb-3 font-medium">Provider</th>
                  <th className="pb-3 font-medium">Resource</th>
                  <th className="pb-3 font-medium">Severity</th>
                  <th className="pb-3 font-medium">Permissions</th>
                  <th className="pb-3 font-medium">URL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {scan.cloudAssets.map((c: any) => (
                  <tr key={c.id} className="hover:bg-panelAlt/30">
                    <td className="py-3"><span className="px-2 py-0.5 rounded bg-panelAlt text-body text-xs uppercase font-bold">{c.provider}</span></td>
                    <td className="py-3 font-medium text-heading">{c.resourceId}</td>
                    <td className="py-3"><SeverityBadge severity={c.severity} /></td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1">
                        {c.permissions?.map((p: string) => <span key={p} className="px-1.5 py-0.5 rounded bg-panelAlt text-subtle text-xs">{p}</span>)}
                      </div>
                    </td>
                    <td className="py-3"><a href={c.url} target="_blank" rel="noreferrer" className="text-brand hover:text-brand text-xs truncate max-w-[200px] inline-block">{c.url}</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(!scan.assets || scan.assets.length === 0) && (!scan.cloudAssets || scan.cloudAssets.length === 0) && (
        <div className="bg-panel border border-line rounded-xl p-12 text-center">
          {scan.status === 'running' || scan.status === 'pending' ? (
            <>
              <div className="w-16 h-16 bg-panelAlt rounded-full flex items-center justify-center mx-auto mb-4">
                <div className="w-8 h-8 border-2 border-brand/35 border-t-transparent rounded-full animate-spin" />
              </div>
              <h3 className="text-lg font-semibold text-body">Scan In Progress</h3>
              <p className="text-muted mt-1">Scanning is still running. Assets will appear here as they are discovered. This page updates automatically.</p>
            </>
          ) : (
            <>
              <div className="w-16 h-16 bg-panelAlt rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
              </div>
              <h3 className="text-lg font-semibold text-body">{scan.coverage?.inconclusive ? 'No Response From Target' : 'No Assets Found'}</h3>
              <p className="text-muted mt-1 max-w-xl mx-auto">
                {scan.coverage?.inconclusive
                  ? (scan.executiveSummary?.scanLimitations?.[0] || `None of the ${scan.coverage.resolvedSubdomains} resolved subdomain(s) responded. The target is likely blocking the scanner. This is not a clean result.`)
                  : 'This scan did not discover any exposed assets or misconfigurations.'}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
