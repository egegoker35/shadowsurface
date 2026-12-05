'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { PLAN_CONFIG } from '@/lib/plans';
import { useLiveRefresh } from '@/lib/useLiveRefresh';
import { authFetch, getToken } from '@/lib/session';

const PLAN_HINT: Record<string, string> = {
  free: 'Free plan: subdomain and top-10 port scans, 2 scans per month, 1 per hour.',
  starter: 'Starter: top-20 ports and CVE checks, 20 scans per month, 5 per hour.',
  professional: 'Professional: full scans, cloud checks and top-50 ports, 200 scans per month.',
  enterprise: 'Enterprise: everything, top-100 ports and bulk scans, up to 50 domains per run.',
};

const SCAN_TYPES = [
  { id: 'subdomain', label: 'Subdomain Only', desc: 'Discover subdomains' },
  { id: 'port', label: 'Port Scan', desc: 'Find open services' },
  { id: 'cve', label: 'CVE Check', desc: 'Known vulnerabilities' },
  { id: 'cloud', label: 'Cloud Scan', desc: 'S3/GCS/Azure checks' },
  { id: 'full', label: 'Full Scan', desc: 'Everything combined' },
  { id: 'bulk', label: 'Bulk Scan', desc: 'Multiple domains via CSV' },
];

export default function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [scans, setScans] = useState<any[]>([]);
  const [target, setTarget] = useState('');
  const [scanType, setScanType] = useState('full');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [paymentMsg, setPaymentMsg] = useState('');
  const [csvName, setCsvName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [token, setToken] = useState<string | null>(null);
  const searchParams = useSearchParams();

  const fetchDashboard = useCallback(async () => {
    const res = await authFetch('/api/dashboard');
    if (res.ok) setData(await res.json());
  }, [token]);

  const fetchScans = useCallback(async () => {
    const res = await authFetch('/api/scans');
    if (res.ok) { const d = await res.json(); setScans(d.scans || []); }
  }, [token]);

  const refreshAll = useCallback(() => {
    if (!token) return;
    fetchDashboard();
    fetchScans();
  }, [token, fetchDashboard, fetchScans]);

  // A change made in the admin console (plan, role, domain policy) reaches an open tab
  // on the next focus or within a minute, without a manual reload.
  useLiveRefresh(refreshAll);

  useEffect(() => {
    setToken(localStorage.getItem('ss_token'));
  }, []);

  useEffect(() => {
    if (token) { fetchDashboard(); fetchScans(); }
    const p = searchParams.get('payment');
    if (p === 'success') {
      setPaymentMsg('Payment successful! Your plan has been upgraded.');
      // Stripe redirects the moment the card is charged; the webhook that grants the plan can
      // land a moment later, so read the plan again instead of showing a stale one.
      const t = setTimeout(() => {
        fetchDashboard();
        fetchScans();
      }, 3000);
      return () => clearTimeout(t);
    }
    if (p === 'failed') setPaymentMsg('Payment failed. Please try again or contact support.');
  }, [token, searchParams, fetchDashboard, fetchScans]);

  useEffect(() => {
    const hasRunning = scans.some((s: any) => s.status === 'running' || s.status === 'pending');
    if (!hasRunning) return;
    const interval = setInterval(() => { fetchScans(); fetchDashboard(); }, 3000);
    return () => clearInterval(interval);
  }, [scans, fetchScans, fetchDashboard]);

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const domains: string[] = [];
      for (const line of lines) {
        const cols = line.split(',').map((c) => c.trim());
        const first = cols[0];
        if (first && /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.[a-zA-Z]{2,}$/.test(first)) domains.push(first);
      }
      if (domains.length > 0) setTarget(domains.join(', '));
      else setError('No valid domains found in CSV. First column must contain domains.');
    };
    reader.readAsText(file);
  };

  const startScan = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError('');
    const res = await authFetch('/api/scans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target, scanType }) });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Failed');
      // The rejection may be a plan that changed while this tab was idle; resync the
      // limits so the form reflects what the account can do now.
      fetchDashboard();
    } else { setTarget(''); setCsvName(''); if (fileInputRef.current) fileInputRef.current.value = ''; fetchScans(); }
    setLoading(false);
  };

  const runningScans = scans.filter((s: any) => s.status === 'running');
  const failedScans = scans.filter((s: any) => s.status === 'failed');

  const plan = data?.plan || 'free';
  // Limits come from the same table the API enforces, so the form can never offer a scan
  // type the server will reject (the old inline copy gave free accounts CVE checks).
  const planConfig = PLAN_CONFIG[plan] || PLAN_CONFIG.free;
  const allowedTypes = planConfig.allowedTypes;
  const canBulk = plan === 'enterprise';
  const scansThisMonth = Number(data?.scansThisMonth) || 0;
  const monthLeft = Math.max(0, planConfig.perMonth - scansThisMonth);

  useEffect(() => {
    // The form used to open on "Full Scan", a paid type, so a free account's first click
    // was always a 403. Once the plan is known, keep the selection inside its allowance.
    if (!data) return;
    if (!allowedTypes.includes(scanType)) setScanType(allowedTypes[0]);
  }, [data, plan, scanType, allowedTypes]);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-brandLight">Workspace</p>
          <h1 className="mt-1 text-[1.6rem] font-semibold leading-none tracking-[-0.015em] text-heading">Dashboard</h1>
        </div>
        <span className="rounded-[3px] border border-brandLight/30 bg-brandLight/10 px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-brandLight">
          {/* No data is not the free plan. Rendering the fallback here is what made a paying
              workspace read "FREE PLAN" whenever the session had silently expired. */}
          {data ? `${plan} plan` : 'Loading…'}
        </span>
      </div>
      {paymentMsg && (
        <div className={`mb-6 px-4 py-3 rounded-lg text-sm ${paymentMsg.includes('successful') ? 'bg-brand/20 border border-brand/35 text-brand' : 'bg-sev-critical/10 border border-sev-critical/35 text-sev-critical'}`}>
          {paymentMsg}
        </div>
      )}
      {runningScans.length > 0 && (
        <div className="mb-6 px-4 py-3 rounded-lg bg-warn/20 border border-warn/35 text-warn text-sm flex items-center gap-2">
          <div className="w-4 h-4 border-2 border-warn/35 border-t-transparent rounded-full animate-spin" />
          {runningScans.length} scan in progress. This may take 1-30 minutes. Auto-refreshing every 3 seconds...
        </div>
      )}
      {failedScans.length > 0 && (
        <div className="mb-6 px-4 py-3 rounded-lg bg-sev-critical/10 border border-sev-critical/35 text-sev-critical text-sm">
          <strong>Failed scans:</strong> {failedScans.map((s: any) => s.target).join(', ')}. Target unreachable or scan timed out after 30 minutes. Try again.
        </div>
      )}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {[
            { v: data.scanCount, l: 'Total scans', tone: 'text-heading' },
            { v: data.assetCount, l: 'Assets', tone: 'text-heading' },
            { v: data.cloudCount, l: 'Cloud issues', tone: 'text-heading' },
            { v: data.highRiskAssets?.length || 0, l: 'High risk', tone: 'text-sev-high' },
          ].map((s) => (
            <div key={s.l} className="rounded-xl border border-line bg-panel px-5 py-4">
              <div className={`text-[1.7rem] font-semibold leading-none tabular-nums ${s.tone}`}>{s.v}</div>
              <div className="mt-2 text-[11px] uppercase tracking-[0.06em] text-subtle">{s.l}</div>
            </div>
          ))}
        </div>
      )}
      <div className="bg-panel border border-line rounded-xl p-6 mb-8">
        <h2 className="mb-4 text-[15px] font-semibold text-heading">New scan</h2>
        {error && <div className="mb-3 text-sev-critical bg-sev-critical/10 border border-sev-critical/35 rounded-lg px-3 py-2 text-sm">{error}</div>}
        <form onSubmit={startScan} className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="example.com or 192.168.1.1 (comma-separated for bulk)" required className="flex-1 px-4 py-2.5 rounded-lg bg-canvas border border-line focus:outline-none focus:ring-2 focus:ring-brandLight/40" />
              <select value={scanType} onChange={(e) => setScanType(e.target.value)} className="px-4 py-2.5 rounded-lg bg-canvas border border-line focus:outline-none focus:ring-2 focus:ring-brandLight/40 text-sm">
                {SCAN_TYPES.map((t) => (
                  <option key={t.id} value={t.id} disabled={!allowedTypes.includes(t.id)}>
                    {t.label}{!allowedTypes.includes(t.id) ? ' (Upgrade)' : ''}
                  </option>
                ))}
              </select>
              <button type="submit" disabled={loading} className="whitespace-nowrap rounded-md bg-brand px-5 py-2.5 font-semibold text-[#04140C] transition hover:bg-[#3EE0A6] disabled:opacity-50">{loading ? 'Starting...' : 'Start scan'}</button>
            </div>
            <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
              {canBulk && (
                <label className="flex w-full cursor-pointer items-center text-xs text-subtle transition-colors hover:text-heading sm:w-auto">
                  <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={handleCsvUpload} />
                  <span className="flex items-center gap-2 rounded-md border border-line bg-panelAlt px-3 py-1.5 transition-colors hover:border-lineStrong">
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                    {csvName || 'Upload CSV'}
                  </span>
                </label>
              )}
            </div>
            <div className="-mt-1 flex flex-col gap-1 text-xs text-subtle">
              <p>
                {SCAN_TYPES.find((t) => t.id === scanType)?.desc}.
                {canBulk ? ' First column of the CSV is read as domains.' : ''}
              </p>
              {data ? (
                <p>
                  {PLAN_HINT[plan] || PLAN_HINT.free}{' '}
                  <span className={monthLeft === 0 ? 'text-sev-high' : 'text-body'}>
                    {planConfig.perMonth >= 9999
                      ? 'Unlimited scans.'
                      : `${scansThisMonth} of ${planConfig.perMonth} scans used this month.`}
                  </span>
                  {monthLeft === 0 && (
                    <>
                      {' '}
                      <Link href="/pricing" className="text-brandLight hover:underline">
                        Upgrade to keep scanning
                      </Link>
                      .
                    </>
                  )}
                </p>
              ) : (
                <p className="text-subtle">Loading your workspace limits…</p>
              )}
            </div>
        </form>
      </div>
      <div className="rounded-xl border border-line bg-panel p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold text-heading">Recent scans</h2>
          <Link href="/dashboard/scans" className="text-[12.5px] text-brandLight hover:underline">
            All scans
          </Link>
        </div>
        {scans.length === 0 ? (
          <p className="text-sm text-subtle">No scans yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-line text-[10px] uppercase tracking-[0.08em] text-subtle">
                <tr>
                  <th className="py-2 font-semibold">Target</th>
                  <th className="py-2 font-semibold">Type</th>
                  <th className="py-2 font-semibold">Status</th>
                  <th className="py-2 font-semibold">Risk</th>
                  <th className="py-2 font-semibold">Started</th>
                  <th className="py-2 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {scans.map((s: any) => (
                  <tr key={s.id} className="border-b border-line/70 last:border-b-0 hover:bg-panelAlt/60">
                    <td className="max-w-[240px] truncate py-2.5 font-mono text-[12px]">
                      <Link href={`/dashboard/scans/${s.id}`} className="text-heading hover:text-brandLight">
                        {s.target}
                      </Link>
                    </td>
                    <td className="py-2.5 capitalize text-muted">{s.scanType || 'full'}</td>
                    <td className="py-2.5">
                      <span
                        className={`inline-block rounded-[3px] border px-1.5 py-0.5 text-[10.5px] font-semibold uppercase leading-tight ${
                          s.status === 'completed'
                            ? 'border-brand/35 bg-brand/10 text-brand'
                            : s.status === 'failed'
                              ? 'border-sev-critical/35 bg-sev-critical/10 text-sev-critical'
                              : s.status === 'cancelled'
                                ? 'border-lineStrong bg-panelAlt text-muted'
                                : 'border-warn/35 bg-warn/10 text-warn'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="py-2.5">
                      {(() => {
                        const risk = (s.executiveSummary as any)?.overallRisk;
                        const tone =
                          risk === 'CRITICAL'
                            ? 'text-sev-critical'
                            : risk === 'HIGH'
                              ? 'text-sev-high'
                              : risk === 'MEDIUM'
                                ? 'text-sev-medium'
                                : risk === 'LOW'
                                  ? 'text-sev-low'
                                  : 'text-subtle';
                        return <span className={`text-[12px] font-semibold uppercase ${tone}`}>{risk || '—'}</span>;
                      })()}
                    </td>
                    <td className="whitespace-nowrap py-2.5 text-[12px] text-subtle">
                      {new Date(s.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right">
                      {s.status === 'running' || s.status === 'pending' ? (
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            await authFetch(`/api/scans/cancel?id=${s.id}`, { method: 'POST' });
                            fetchScans();
                          }}
                          className="rounded-[3px] border border-sev-critical/35 px-2 py-0.5 text-[11px] text-sev-critical transition-colors hover:bg-sev-critical/10"
                        >
                          Cancel
                        </button>
                      ) : (
                        <Link
                          href={`/dashboard/scans/${s.id}/report`}
                          className="text-[12px] text-brandLight hover:underline"
                        >
                          Report
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
