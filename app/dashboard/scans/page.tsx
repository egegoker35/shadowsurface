'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveRefresh } from '@/lib/useLiveRefresh';
import Link from 'next/link';

/**
 * Scan history. The workspace navigation always pointed at /dashboard/scans, but only the
 * /dashboard/scans/[id] route existed, so that link landed on a 404. This page is the list.
 */

type Scan = {
  id: string;
  target: string;
  type?: string | null;
  status: string;
  createdAt: string;
  durationSeconds?: number | null;
  highRiskAssets?: number | null;
  executiveSummary?: { overallRisk?: string | number | null } | null;
};

const FILTERS = ['all', 'completed', 'running', 'failed'] as const;

function statusTone(status: string) {
  if (status === 'completed') return 'border-brand/35 bg-brand/10 text-brand';
  if (status === 'running' || status === 'queued') return 'border-brand/40 bg-brand/10 text-brandLight';
  if (status === 'failed') return 'border-sev-critical/35 bg-sev-critical/10 text-sev-critical';
  return 'border-lineStrong bg-panelAlt text-muted';
}

function riskTone(risk: unknown) {
  const r = String(risk ?? '').toLowerCase();
  if (r === 'critical') return 'text-sev-critical';
  if (r === 'high') return 'text-sev-high';
  if (r === 'medium') return 'text-sev-medium';
  if (r === 'low') return 'text-sev-low';
  if (r === 'info') return 'text-sev-info';
  return 'text-muted';
}

export default function ScansPage() {
  const [scans, setScans] = useState<Scan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_token') : null;

  const loadScans = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/scans', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      if (!res.ok) throw new Error('Could not load scans');
      const d = await res.json();
      setScans(d.scans || []);
      setError('');
    } catch {
      setError('Could not load scans. Reload the page to try again.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadScans(); }, [loadScans]);
  useLiveRefresh(loadScans);

  const visible = useMemo(
    () => (filter === 'all' ? scans : scans.filter((s) => s.status === filter)),
    [scans, filter]
  );

  const counts = useMemo(
    () => ({
      all: scans.length,
      completed: scans.filter((s) => s.status === 'completed').length,
      running: scans.filter((s) => s.status === 'running' || s.status === 'queued').length,
      failed: scans.filter((s) => s.status === 'failed').length,
    }),
    [scans]
  );

  return (
    <div className="text-body">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-brandLight">History</p>
          <h1 className="mt-1 text-[1.6rem] font-semibold leading-none tracking-[-0.015em] text-heading">Scans</h1>
          <p className="mt-2 text-[13px] text-muted">Every scan your organization has run, newest first.</p>
        </div>
        <Link
          href="/dashboard"
          className="rounded-md bg-brand px-4 py-2 text-[13px] font-semibold text-[#04140C] transition hover:bg-[#3EE0A6]"
        >
          New scan
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={`rounded-md border px-3 py-1.5 text-[12.5px] font-medium capitalize transition-colors ${
              filter === f
                ? 'border-brand bg-brand/12 text-brandLight'
                : 'border-line bg-panel text-muted hover:border-lineStrong hover:text-body'
            }`}
          >
            {f}
            <span className="ml-1.5 font-mono text-[11px] text-subtle">{counts[f]}</span>
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-5 border border-danger/30 bg-dangerSoft px-4 py-3 text-[13px] text-danger">{error}</div>
      )}

      <div className="mt-5 overflow-hidden rounded-lg border border-line bg-panel">
        {loading ? (
          <p className="px-5 py-10 text-center text-[13px] text-muted">Loading scans…</p>
        ) : visible.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-[14px] font-medium text-heading">No scans here yet</p>
            <p className="mx-auto mt-1.5 max-w-sm text-[13px] text-muted">
              Start a scan from the overview page. Subdomain discovery and the first ports complete in under a
              minute.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-line bg-panelAlt text-[10px] uppercase tracking-[0.08em] text-subtle">
                  <th className="px-4 py-2.5 font-semibold">Target</th>
                  <th className="px-4 py-2.5 font-semibold">Type</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Risk</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Duration</th>
                  <th className="px-4 py-2.5 font-semibold">Started</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Report</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => (
                  <tr key={s.id} className="border-b border-line/70 last:border-b-0 hover:bg-panelAlt/60">
                    <td className="max-w-[240px] truncate px-4 py-2.5 font-mono text-[12px] text-heading">
                      {s.target}
                    </td>
                    <td className="px-4 py-2.5 text-[12.5px] capitalize text-muted">{s.type || 'full'}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-block rounded-[3px] border px-1.5 py-0.5 text-[10.5px] font-semibold uppercase leading-tight ${statusTone(
                          s.status
                        )}`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-2.5 text-[12px] font-semibold uppercase ${riskTone(
                        s.executiveSummary?.overallRisk
                      )}`}
                    >
                      {String(s.executiveSummary?.overallRisk ?? '—')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[11.5px] text-subtle">
                      {s.durationSeconds ? `${s.durationSeconds.toFixed(1)}s` : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-[12px] text-muted">
                      {new Date(s.createdAt).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right text-[12px]">
                      <Link href={`/dashboard/scans/${s.id}/report`} className="text-brandLight hover:underline">
                        Report
                      </Link>
                      <span className="mx-1.5 text-subtle">·</span>
                      <Link href={`/dashboard/scans/${s.id}/changes`} className="text-muted hover:text-body">
                        Changes
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="mt-4 text-[12px] text-subtle">
        The {scans.length} most recent scans are shown. Each report link keeps working for as long as the scan
        exists.
      </p>
    </div>
  );
}
