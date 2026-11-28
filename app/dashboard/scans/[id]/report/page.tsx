'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

export default function ScanReportPage() {
  const { id } = useParams();
  const [scan, setScan] = useState<any>(null);
  const [orgName, setOrgName] = useState('');
  const [loading, setLoading] = useState(true);
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_token') : null;

  useEffect(() => {
    if (!id || !token) return;
    fetch(`/api/scans/${id}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        setScan(data.scan);
        setOrgName(data.organization?.name || '');
      })
      .finally(() => setLoading(false));
  }, [id, token]);

  const printPDF = () => window.print();

  if (loading) return <div className="min-h-screen flex items-center justify-center text-subtle">Loading report...</div>;
  if (!scan) return <div className="min-h-screen flex items-center justify-center text-subtle">Report not found</div>;

  const summary = scan.executiveSummary || {};
  const stats = scan.statistics || {};
  const assets = scan.assets || [];
  const cloudAssets = scan.cloudAssets || [];
  const dns = scan.dnsAnalysis || null;

  const severityCount = (severity: string) => {
    let count = assets.reduce((acc: number, a: any) => acc + (a.findings || []).filter((f: any) => f.severity === severity).length, 0);
    count += cloudAssets.filter((c: any) => c.severity === severity).length;
    return count;
  };

  const allWebVulns = assets.flatMap((a: any) => a.webVulns || []);
  const allFindings = assets.flatMap((a: any) => a.findings || []);

  const gradeColor = (grade?: string) => {
    if (!grade) return 'bg-panelAlt text-muted';
    if (['A+','A'].includes(grade)) return 'bg-sev-low/12 text-sev-low';
    if (grade === 'B') return 'bg-info/12 text-info';
    if (grade === 'C') return 'bg-sev-medium/12 text-sev-medium';
    if (grade === 'D') return 'bg-sev-high/12 text-sev-high';
    return 'bg-sev-critical/12 text-sev-critical';
  };

  return (
    <div className="report-doc min-h-screen bg-canvas text-body">
      <div className="no-print mx-auto flex max-w-5xl justify-end px-8 pt-6 md:px-12">
        <button
          onClick={printPDF}
          className="rounded-[4px] bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110"
        >
          Download PDF
        </button>
      </div>
      <div className="mx-auto max-w-5xl px-8 pb-12 pt-4 md:px-12">
        <div className="mb-8 border-b border-lineStrong pb-6">
          <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.12em] text-brandLight">
            Attack surface report
          </div>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-serif text-[2.1rem] leading-none tracking-[-0.02em] text-heading">{scan.target || orgName || 'ShadowSurface'}</h1>
              <p className="mt-2 text-sm text-muted">Attack surface intelligence report{orgName ? ` for ${orgName}` : ''}</p>
              <p className="text-xs text-subtle mt-1">
                Prepared by {process.env.NEXT_PUBLIC_OPERATOR_NAME || 'ShadowSurface Security'} &bull; Reporting period{' '}
                {new Date(scan.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}
              </p>
            </div>
            <div className="text-left text-sm text-muted sm:text-right">
              <p>Report ID: <span className="font-mono text-heading">{scan.id}</span></p>
              <p>Generated: {new Date(scan.completedAt || scan.createdAt).toLocaleString()}</p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="md:col-span-2 bg-panelAlt border border-line rounded-xl p-6">
            <h2 className="text-sm font-bold uppercase tracking-wider text-muted mb-2">Target</h2>
            <p className="text-2xl font-bold text-heading">{scan.target}</p>
            <p className="text-sm text-muted mt-1">Scan type: {scan.scanType || 'Full'} &bull; Duration: {Math.round(scan.durationSeconds || 0)}s</p>
          </div>
          <div className={`rounded-xl p-6 text-center border-2 ${
            summary.overallRisk === 'CRITICAL' ? 'bg-sev-critical/10 border-sev-critical/35 text-sev-critical' :
            summary.overallRisk === 'HIGH' ? 'bg-sev-high/10 border-sev-high/35 text-sev-high' :
            summary.overallRisk === 'MEDIUM' ? 'bg-sev-medium/10 border-sev-medium/35 text-sev-medium' :
            summary.overallRisk === 'INCONCLUSIVE' ? 'bg-panelAlt border-lineStrong text-body' :
            'bg-sev-low/10 border-sev-low/35 text-sev-low'
          }`}>
            <h2 className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">Overall risk</h2>
            <p className="text-3xl font-extrabold">{summary.overallRisk || 'INCONCLUSIVE'}</p>
            <p className="mt-1 text-[12.5px] text-muted">
              {(() => {
                // The headline label comes from the highest asset risk score, so it can read
                // HIGH while no single high finding exists. Show the real mix underneath.
                const mix = [
                  { k: 'critical', n: severityCount('critical') },
                  { k: 'high', n: severityCount('high') },
                  { k: 'medium', n: severityCount('medium') },
                  { k: 'low', n: severityCount('low') },
                ].filter((p) => p.n > 0);
                return mix.length ? mix.map((p) => `${p.n} ${p.k}`).join(' · ') : 'No findings recorded';
              })()}
            </p>
            <p className="mt-0.5 font-mono text-[11.5px] text-muted">score {summary.riskScore || 0}/100</p>
          </div>
        </div>
        {(scan.coverage?.inconclusive || (summary.scanLimitations?.length || 0) > 0) && (
          <div className={`mb-8 rounded-xl border-2 p-5 ${scan.coverage?.inconclusive ? 'border-lineStrong bg-panelAlt' : 'border-warn/35 bg-warnSoft'}`}>
            <p className="text-sm font-bold text-body mb-1">
              {scan.coverage?.inconclusive ? 'No evidence collected — this is not a clean result' : 'Coverage limitation'}
            </p>
            {(summary.scanLimitations || []).map((l: string) => (
              <p key={l} className="text-sm text-body mt-1">{l}</p>
            ))}
            {scan.coverage && (
              <p className="text-xs text-muted mt-2">
                Resolved subdomains: {scan.coverage.resolvedSubdomains} · Responding services: {scan.coverage.scannedAssets} · Unreachable: {scan.coverage.unreachable}
              </p>
            )}
          </div>
        )}
        <div className="mb-8 grid grid-cols-3 gap-3 md:grid-cols-6">
          {/* A zero is not a risk. Only colour a counter once it has something to report. */}
          {[
            { label: 'Subdomains', value: stats.totalSubdomains || 0, tone: 'text-heading' },
            { label: 'Assets', value: stats.totalAssets || 0, tone: 'text-heading' },
            { label: 'Cloud', value: stats.totalCloudAssets || 0, tone: 'text-info' },
            { label: 'CVEs', value: stats.totalCVEs || 0, tone: 'text-sev-critical' },
            { label: 'Web vulns', value: stats.totalWebVulns || 0, tone: 'text-sev-high' },
            { label: 'SSL issues', value: stats.sslIssues || 0, tone: 'text-warn' },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border border-line bg-panelAlt p-3 text-center">
              <div className={`font-mono text-xl leading-none ${s.value > 0 ? s.tone : 'text-heading'}`}>{s.value}</div>
              <div className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.05em] text-muted">{s.label}</div>
            </div>
          ))}
        </div>
        {(() => {
          const rows = [
            { label: 'Critical', count: severityCount('critical'), color: 'bg-sev-critical' },
            { label: 'High', count: severityCount('high'), color: 'bg-sev-high' },
            { label: 'Medium', count: severityCount('medium'), color: 'bg-sev-medium' },
            { label: 'Low', count: severityCount('low'), color: 'bg-sev-low' },
            { label: 'Info', count: severityCount('info'), color: 'bg-subtle' },
          ];
          const max = Math.max(...rows.map((r) => r.count), 1);
          return (
            <div className="mb-8 rounded-xl border border-line bg-panelAlt p-6">
              <h2 className="mb-4 text-lg font-bold">Severity distribution</h2>
              <div className="space-y-2.5">
                {rows.map((r) => (
                  <div key={r.label} className="flex items-center gap-3">
                    <span className="w-[68px] shrink-0 text-[11px] uppercase tracking-[0.05em] text-muted">{r.label}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-line/60">
                      <span
                        className={`block h-full rounded-full ${r.color}`}
                        style={{ width: `${(r.count / max) * 100}%` }}
                      />
                    </span>
                    <span className="w-8 text-right font-mono text-[12px] text-heading">{r.count}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
        {summary.threatActors && summary.threatActors.length > 0 && (
          <div className="bg-sev-critical/10 border border-sev-critical/35 rounded-xl p-6 mb-8">
            <h2 className="text-lg font-bold mb-3 text-sev-critical">Threat Actors Likely to Target This Surface</h2>
            <div className="flex flex-wrap gap-2">
              {summary.threatActors.map((actor: string, i: number) => (
                <span key={i} className="px-3 py-1 rounded-full bg-sev-critical/12 text-sev-critical text-sm font-semibold border border-sev-critical/35">{actor}</span>
              ))}
            </div>
          </div>
        )}
        {assets.length > 0 && (
          <div className="mb-8">
            <h2 className="text-lg font-bold mb-4">Discovered Assets ({assets.length})</h2>
            <div className="overflow-x-auto border border-line rounded-xl">
              <table className="w-full text-sm">
                <thead className="bg-panelAlt">
                  <tr className="text-left text-xs uppercase tracking-wider text-muted">
                    <th className="px-4 py-3 font-bold">Subdomain</th>
                    <th className="px-4 py-3 font-bold">IP</th>
                    <th className="px-4 py-3 font-bold">Port</th>
                    <th className="px-4 py-3 font-bold">Technology</th>
                    <th className="px-4 py-3 font-bold">WAF</th>
                    <th className="px-4 py-3 font-bold">SSL</th>
                    <th className="px-4 py-3 font-bold">CVEs</th>
                    <th className="px-4 py-3 font-bold">Paths</th>
                    <th className="px-4 py-3 font-bold text-right">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {assets.map((a: any) => (
                    <tr key={a.id} className="hover:bg-panelAlt">
                      <td className="px-4 py-3 font-medium">{a.subdomain}</td>
                      <td className="px-4 py-3 text-muted font-mono text-xs">{a.ip}</td>
                      <td className="px-4 py-3"><span className="px-2 py-0.5 rounded bg-line text-body text-xs font-bold">{a.port}</span></td>
                      <td className="px-4 py-3">
                        {a.technologies?.length ? (
                          <div className="flex flex-wrap gap-1">
                            {a.technologies.slice(0, 4).map((t: any) => (
                              <span key={`${t.name}-${t.version || ''}`} className="px-1.5 py-0.5 rounded bg-panelAlt text-body text-[10px] font-medium border border-line">
                                {t.name}{t.version ? ` ${t.version}` : ''}
                              </span>
                            ))}
                            {a.technologies.length > 4 && <span className="text-[10px] text-muted">+{a.technologies.length - 4}</span>}
                          </div>
                        ) : (a.technology ? `${a.technology} ${a.version || ''}` : '-')}
                      </td>
                      <td className="px-4 py-3">{a.waf ? <span className="px-1.5 py-0.5 rounded bg-info/12 text-info text-[10px] font-bold">{a.waf}</span> : '-'}</td>
                      <td className="px-4 py-3">{a.sslGrade ? <span className={`px-2 py-0.5 rounded text-xs font-bold ${gradeColor(a.sslGrade)}`}>{a.sslGrade}</span> : '-'}</td>
                      <td className="px-4 py-3">
                        {a.cves?.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {a.cves.slice(0, 3).map((cve: string) => {
                              const d = (a.cveDetails || []).find((x: any) => x.id === cve);
                              return (
                                <span key={cve} className="px-1.5 py-0.5 rounded bg-sev-critical/12 text-sev-critical text-[10px] font-bold border border-sev-critical/35">
                                  {cve}
                                  {d?.component && <span className="font-normal opacity-80"> · {d.component}{d.version ? ` ${d.version}` : ''}</span>}
                                </span>
                              );
                            })}
                            {a.cves.length > 3 && <span className="text-[10px] text-muted">+{a.cves.length - 3}</span>}
                          </div>
                        ) : <span className="text-subtle">-</span>}
                      </td>
                      <td className="px-4 py-3">
                        {a.discoveredEndpoints?.length > 0
                          ? <span className="px-2 py-0.5 rounded bg-panelAlt text-body text-[10px] font-bold border border-line">{a.discoveredEndpoints.length} discovered</span>
                          : <span className="text-subtle">-</span>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                          a.riskScore >= 70 ? 'bg-sev-critical/12 text-sev-critical' :
                          a.riskScore >= 40 ? 'bg-sev-high/12 text-sev-high' :
                          'bg-sev-low/12 text-sev-low'
                        }`}>{a.riskScore}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {assets.some((a: any) => a.cves?.length > 0) && (
              <p className="text-xs text-muted mt-2">
                CVE matches come from detected component versions (banner/fingerprint). They indicate that a component may be affected — no CVE was exploited during this scan.
              </p>
            )}
            {assets.some((a: any) => a.discoveredEndpoints?.length > 0) && (
              <div className="mt-3 border border-line rounded-xl bg-panel p-4">
                <h3 className="text-sm font-bold text-body mb-2">Discovered Endpoints</h3>
                <p className="text-xs text-muted mb-3">Same-origin links, forms and API paths found in the fetched pages. Informational — these are entry points an attacker would inspect.</p>
                <div className="space-y-3">
                  {assets.filter((a: any) => a.discoveredEndpoints?.length > 0).map((a: any) => (
                    <div key={`ep-${a.id}`}>
                      <div className="text-xs font-semibold text-muted mb-1">{a.subdomain}:{a.port} <span className="text-subtle font-normal">({a.discoveredEndpoints.length})</span></div>
                      <div className="flex flex-wrap gap-1">
                        {a.discoveredEndpoints.slice(0, 12).map((ep: string) => (
                          <span key={ep} className="px-1.5 py-0.5 rounded bg-panelAlt text-muted text-[10px] font-mono border border-line break-all">{ep.replace(/^https?:\/\/[^/]+/, '') || '/'}</span>
                        ))}
                        {a.discoveredEndpoints.length > 12 && <span className="text-[10px] text-muted">+{a.discoveredEndpoints.length - 12} more</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {allWebVulns.length > 0 && (
          <div className="mb-8">
            <h2 className="text-lg font-bold mb-4">Web Vulnerabilities ({allWebVulns.length})</h2>
            <div className="space-y-2">
              {allWebVulns.map((v: any, i: number) => (
                <div key={i} className="bg-sev-high/10 border border-sev-high/35 rounded-lg px-4 py-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      v.severity === 'critical' ? 'bg-sev-critical/12 text-sev-critical' :
                      v.severity === 'high' ? 'bg-sev-high/12 text-sev-high' :
                      v.severity === 'medium' ? 'bg-sev-medium/12 text-sev-medium' :
                      'bg-info/12 text-info'
                    }`}>{v.severity}</span>
                    <span className="text-xs font-bold text-body uppercase">{v.type}</span>
                    <span className="text-[10px] text-muted">({v.confidence})</span>
                  </div>
                  <p className="text-sm text-body">{v.description}</p>
                  {v.url && <p className="text-xs text-muted font-mono mt-1">{v.url}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
        {allFindings.filter((f: any) => f.severity !== 'info').length > 0 && (
          <div className="mb-8">
            <h2 className="text-lg font-bold mb-4">Security Findings ({allFindings.filter((f: any) => f.severity !== 'info').length})</h2>
            <div className="overflow-x-auto border border-line rounded-xl">
              <table className="w-full text-sm">
                <thead className="bg-panelAlt">
                  <tr className="text-left text-xs uppercase tracking-wider text-muted">
                    <th className="px-4 py-3 font-bold">Type</th>
                    <th className="px-4 py-3 font-bold">Severity</th>
                    <th className="px-4 py-3 font-bold">Description</th>
                    <th className="px-4 py-3 font-bold">Asset</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {allFindings.filter((f: any) => f.severity !== 'info').map((f: any, i: number) => (
                    <tr key={i} className="hover:bg-panelAlt">
                      <td className="px-4 py-3 text-xs font-bold text-muted uppercase">{f.type.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          f.severity === 'critical' ? 'bg-sev-critical/12 text-sev-critical' :
                          f.severity === 'high' ? 'bg-sev-high/12 text-sev-high' :
                          f.severity === 'medium' ? 'bg-sev-medium/12 text-sev-medium' :
                          'bg-info/12 text-info'
                        }`}>{f.severity}</span>
                      </td>
                      <td className="px-4 py-3 text-sm text-body">{f.description}</td>
                      <td className="px-4 py-3 text-xs text-muted font-mono">{f.port ? `Port ${f.port}` : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {cloudAssets.length > 0 && (
          <div className="mb-8">
            <h2 className="text-lg font-bold mb-4">Cloud Misconfigurations ({cloudAssets.length})</h2>
            <div className="space-y-2">
              {cloudAssets.map((c: any) => (
                <div key={c.id} className="flex items-center justify-between bg-panelAlt border border-line rounded-lg px-4 py-3">
                  <div>
                    <span className="text-xs font-bold uppercase text-muted">{c.provider}</span>
                    <p className="text-sm font-medium">{c.resourceId}</p>
                    <p className="text-xs text-muted">{c.misconfigurations?.[0]?.description || ''}</p>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-xs font-bold uppercase ${
                    c.severity === 'critical' ? 'bg-sev-critical/12 text-sev-critical' :
                    c.severity === 'high' ? 'bg-sev-high/12 text-sev-high' :
                    'bg-sev-medium/12 text-sev-medium'
                  }`}>{c.severity}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {assets.some((a: any) => a.sslInfo) && (
          <div className="mb-8">
            <h2 className="text-lg font-bold mb-4">SSL Certificates</h2>
            <div className="overflow-x-auto border border-line rounded-xl">
              <table className="w-full text-sm">
                <thead className="bg-panelAlt">
                  <tr className="text-left text-xs uppercase tracking-wider text-muted">
                    <th className="px-4 py-3 font-bold">Subdomain</th>
                    <th className="px-4 py-3 font-bold">Grade</th>
                    <th className="px-4 py-3 font-bold">Issuer</th>
                    <th className="px-4 py-3 font-bold">TLS Version</th>
                    <th className="px-4 py-3 font-bold">Valid To</th>
                    <th className="px-4 py-3 font-bold">Days Left</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {assets.filter((a: any) => a.sslInfo).map((a: any) => (
                    <tr key={a.id} className="hover:bg-panelAlt">
                      <td className="px-4 py-3 font-medium">{a.subdomain}</td>
                      <td className="px-4 py-3">{a.sslGrade ? <span className={`px-2 py-0.5 rounded text-xs font-bold ${gradeColor(a.sslGrade)}`}>{a.sslGrade}</span> : '-'}</td>
                      <td className="px-4 py-3 text-muted">{a.sslInfo.issuer || '-'}</td>
                      <td className="px-4 py-3 text-xs font-mono">{a.sslInfo.tlsVersion || '-'}</td>
                      <td className="px-4 py-3 text-muted text-xs">{a.sslInfo.validTo ? new Date(a.sslInfo.validTo).toLocaleDateString() : '-'}</td>
                      <td className="px-4 py-3">
                        {a.sslInfo.daysRemaining !== undefined ? (
                          <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                            a.sslInfo.daysRemaining < 7 ? 'bg-sev-critical/12 text-sev-critical' :
                            a.sslInfo.daysRemaining < 30 ? 'bg-sev-high/12 text-sev-high' :
                            'bg-sev-low/12 text-sev-low'
                          }`}>{a.sslInfo.daysRemaining} days</span>
                        ) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {dns && (
          <div className="mb-8">
            <h2 className="text-lg font-bold mb-4">DNS Analysis</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div className="bg-panelAlt border border-line rounded-xl p-4">
                <h3 className="text-xs font-bold uppercase text-muted mb-3">Email Security</h3>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm"><span className="text-muted">SPF Policy</span><span className={`font-bold ${!dns.spfPolicy ? 'text-muted' : dns.spfPolicy === 'strict' ? 'text-sev-low' : dns.spfPolicy === 'softfail' ? 'text-sev-medium' : 'text-sev-critical'}`}>{dns.spfPolicy || 'Not determined'}</span></div>
                  <div className="flex justify-between text-sm"><span className="text-muted">DMARC Policy</span><span className={`font-bold ${!dns.dmarcPolicy ? 'text-muted' : dns.dmarcPolicy === 'reject' ? 'text-sev-low' : dns.dmarcPolicy === 'quarantine' ? 'text-sev-medium' : 'text-sev-critical'}`}>{dns.dmarcPolicy || 'Not determined'}</span></div>
                  {/* DKIM selectors are provider-chosen: when none of the well-known selectors answer, the only honest value is "not determined". */}
                  <div className="flex justify-between text-sm"><span className="text-muted">DKIM</span><span className={`font-bold ${dns.dkimPresent === true ? 'text-sev-low' : 'text-muted'}`}>{dns.dkimPresent === true ? 'Detected' : 'Not determined'}</span></div>
                </div>
              </div>
              <div className="bg-panelAlt border border-line rounded-xl p-4">
                <h3 className="text-xs font-bold uppercase text-muted mb-3">DNS Records</h3>
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {(dns.records || []).slice(0, 10).map((r: any, i: number) => (
                    <div key={i} className="flex gap-2 text-xs">
                      <span className="px-1.5 py-0.5 rounded bg-line text-body font-bold">{r.type}</span>
                      <span className="text-muted truncate">{r.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
        {summary.recommendations && summary.recommendations.length > 0 && (
          <div className="bg-panelAlt border border-line rounded-xl p-6 mb-8">
            <h2 className="text-lg font-bold mb-4">Recommendations</h2>
            <ol className="list-decimal list-inside space-y-2">
              {summary.recommendations.map((r: string, i: number) => (
                <li key={i} className="text-sm text-body">{r}</li>
              ))}
            </ol>
          </div>
        )}
        <div className="border-t border-line pt-6 text-center text-xs text-subtle">
          <p>Generated by ShadowSurface — Attack Surface Intelligence Platform</p>
          <p className="mt-1">&copy; {new Date().getFullYear()} ShadowSurface. Confidential.</p>
        </div>
      </div>
      <style jsx global>{`@media print { .no-print { display: none !important; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>
    </div>
  );
}
