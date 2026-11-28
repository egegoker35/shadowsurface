'use client';
import { useState } from 'react';
import ScanDetailModal from './ScanDetailModal';
import Pagination from './Pagination';

const STATUS_STYLES: Record<string, string> = {
  completed: 'bg-sev-low/10 text-sev-low border-sev-low/35',
  running: 'bg-info/10 text-info border-info/35',
  pending: 'bg-warn/10 text-warn border-warn/35',
  failed: 'bg-sev-critical/10 text-sev-critical border-sev-critical/35',
};

const RISK_STYLES: Record<string, string> = {
  CRITICAL: 'bg-sev-critical/10 text-sev-critical border-sev-critical/35',
  HIGH: 'bg-sev-high/10 text-sev-high border-sev-high/35',
  MEDIUM: 'bg-warn/10 text-warn border-warn/35',
  LOW: 'bg-sev-low/10 text-sev-low border-sev-low/35',
  INCONCLUSIVE: 'bg-line/10 text-subtle border-lineStrong',
};

const PLAN_STYLES: Record<string, string> = {
  free: 'bg-panelAlt/80 text-subtle border-line',
  starter: 'bg-info/10 text-info border-info/35',
  professional: 'bg-brand/10 text-brandLight border-brand/40',
  enterprise: 'bg-warn/10 text-warn border-warn/35',
};

export default function ScansTable({
  scans,
  total,
  page,
  pages,
  pageSize,
  onPage,
  onRefresh,
  compact = false,
}: {
  scans: any[];
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  onPage: (p: number) => void;
  onRefresh: () => void;
  compact?: boolean;
}) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_admin_token') : null;
  const [selectedScan, setSelectedScan] = useState<any>(null);

  // The list query does not carry assets, cloud assets or statistics; load them when a
  // row is opened so the modal shows real findings instead of zeroed counters.
  const openScan = async (row: any) => {
    setSelectedScan(row);
    try {
      const res = await fetch(`/api/admin?section=scan&id=${encodeURIComponent(row.id)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.scan) setSelectedScan(d.scan);
    } catch {
      // Keep the row we already have; the modal still renders its summary.
    }
  };

  const del = async (scanId: string) => {
    if (!confirm('Delete this scan and its assets?')) return;
    const res = await fetch(`/api/admin/delete-scan?id=${scanId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) onRefresh();
    else alert('Delete failed.');
  };

  return (
    <div className="bg-panel/80 border border-line rounded-2xl overflow-hidden shadow-xl shadow-black/20">
      <div className="px-7 py-5 border-b border-line flex justify-between items-center">
        <div>
          <h3 className="text-lg font-bold text-heading">{compact ? 'Recent scans' : 'Scans'}</h3>
          <p className="text-xs text-muted mt-0.5">
            {compact ? 'Newest first' : `${total} scan(s) match this view`}
          </p>
        </div>
        <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-panelAlt/80 text-body border border-line">
          {total} total
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-[11px] text-muted uppercase tracking-wider bg-canvas/60 border-b border-line">
            <tr>
              <th className="px-7 py-3.5 font-semibold">Target</th>
              <th className="px-7 py-3.5 font-semibold">User</th>
              <th className="px-7 py-3.5 font-semibold">Plan</th>
              <th className="px-7 py-3.5 font-semibold">Status</th>
              <th className="px-7 py-3.5 font-semibold">Risk</th>
              <th className="px-7 py-3.5 font-semibold">Date</th>
              <th className="px-7 py-3.5 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {scans.length === 0 && (
              <tr>
                <td colSpan={7} className="px-7 py-16 text-center text-muted text-sm">
                  No scans match this view.
                </td>
              </tr>
            )}
            {scans.map((s: any) => {
              const risk = s.executiveSummary?.overallRisk;
              return (
                <tr key={s.id} className="border-b border-line hover:bg-panelAlt/30 transition-colors">
                  <td className="px-7 py-4">
                    <button onClick={() => openScan(s)} className="font-semibold text-heading hover:text-sev-low transition-colors text-left">
                      {s.target}
                    </button>
                    <div className="text-[11px] text-muted mt-0.5">
                      {s.scanType}
                      {s.durationSeconds ? ` · ${Math.round(s.durationSeconds)}s` : ''}
                    </div>
                  </td>
                  <td className="px-7 py-4 text-subtle text-xs">{s.createdBy?.email || '—'}</td>
                  <td className="px-7 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize border ${PLAN_STYLES[s.org?.plan] || PLAN_STYLES.free}`}>
                      {s.org?.plan || 'free'}
                    </span>
                  </td>
                  <td className="px-7 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize border ${STATUS_STYLES[s.status] || STATUS_STYLES.pending}`}>
                      {s.status}
                    </span>
                  </td>
                  <td className="px-7 py-4">
                    {risk ? (
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${RISK_STYLES[risk] || RISK_STYLES.INCONCLUSIVE}`}>
                        {risk}
                      </span>
                    ) : (
                      <span className="text-body text-xs">—</span>
                    )}
                  </td>
                  <td className="px-7 py-4 text-muted text-xs">
                    {new Date(s.createdAt).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="px-7 py-4">
                    <div className="flex gap-1.5 justify-end">
                      <button
                        onClick={() => openScan(s)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-line text-body hover:bg-panelAlt/60 transition-colors"
                      >
                        View
                      </button>
                      <button
                        onClick={() => del(s.id)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-sev-critical/35 text-sev-critical hover:bg-sev-critical/20 transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!compact && <Pagination page={page} pages={pages} total={total} shown={pageSize} onPage={onPage} />}
      {selectedScan && <ScanDetailModal scan={selectedScan} onClose={() => setSelectedScan(null)} />}
    </div>
  );
}
