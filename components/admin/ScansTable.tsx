'use client';
import { Fragment, useState } from 'react';
import ScanDetailModal from './ScanDetailModal';
import Pagination from './Pagination';
import { ConfirmAction, InlineError } from '@/components/InlineAction';
import { useRowState, adminFetch } from './rowState';

const STATUS_STYLES: Record<string, string> = {
  completed: 'bg-brand/10 text-brand border-brand/35',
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
  onClear,
  compact = false,
}: {
  scans: any[];
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  onPage: (p: number) => void;
  onRefresh: () => void;
  onClear?: () => void;
  compact?: boolean;
}) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_admin_token') : null;
  const { state, patch, run } = useRowState();
  const [selectedScan, setSelectedScan] = useState<any>(null);

  // The list query does not carry assets, cloud assets or statistics; load them when a
  // row is opened so the modal shows real findings instead of zeroed counters.
  const openScan = async (row: any) => {
    setSelectedScan(row);
    try {
      const d = await adminFetch(`/api/admin?section=scan&id=${encodeURIComponent(row.id)}`, {}, token);
      if (d?.scan) setSelectedScan(d.scan);
    } catch {
      // Keep the row we already have; the modal still renders its summary.
    }
  };

  const del = (s: any) =>
    run(
      s.id,
      'delete',
      async () => {
        await adminFetch(`/api/admin/delete-scan?id=${encodeURIComponent(s.id)}`, { method: 'DELETE' }, token);
        return 'Scan deleted';
      },
      onRefresh
    );

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
        <div className="flex items-baseline gap-2.5">
          <h3 className="text-sm font-semibold text-heading">{compact ? 'Recent scans' : 'Scans'}</h3>
          <span className="text-xs tabular-nums text-muted">
            {compact ? 'Newest first' : `${total} ${total === 1 ? 'scan' : 'scans'}`}
          </span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-panelAlt/40 text-[10px] uppercase tracking-[0.12em] text-muted">
            <tr>
              <th className="px-3 py-3 font-semibold sm:px-6">Target</th>
              <th className="hidden px-6 py-3 font-semibold sm:table-cell">User</th>
              <th className="hidden px-6 py-3 font-semibold sm:table-cell">Plan</th>
              <th className="px-3 py-3 font-semibold sm:px-6">Status</th>
              <th className="px-3 py-3 font-semibold sm:px-6">Risk</th>
              <th className="hidden px-6 py-3 font-semibold sm:table-cell">Date</th>
              <th className="px-3 py-3 text-right font-semibold sm:px-6">
                <span className="sr-only">Scan actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {scans.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center">
                  <p className="text-sm text-muted">No scans match this view.</p>
                  {onClear && (
                    <button
                      type="button"
                      onClick={onClear}
                      className="mt-3 rounded-lg border border-line px-3 py-1.5 text-[11px] font-bold text-body transition-colors hover:border-lineStrong hover:text-heading"
                    >
                      Clear filter
                    </button>
                  )}
                </td>
              </tr>
            )}
            {scans.map((s: any) => {
              const risk = s.executiveSummary?.overallRisk;
              const st = state[s.id] || {};
              return (
                <Fragment key={s.id}>
                  <tr
                    className={`border-b border-line transition-colors hover:bg-panelAlt/25 ${
                      st.busy === 'delete' ? 'opacity-60' : ''
                    } ${st.saved ? 'bg-brand/[0.04]' : ''}`}
                  >
                    <td className="px-3 py-3.5 sm:px-6">
                      <button
                        type="button"
                        onClick={() => openScan(s)}
                        className="text-left font-semibold text-heading transition-colors hover:text-brandLight"
                      >
                        {s.target}
                      </button>
                      <div className="mt-0.5 text-[10px] text-muted">
                        {s.scanType}
                        {s.durationSeconds ? ` · ${Math.round(s.durationSeconds)}s` : ''}
                      </div>
                    </td>
                    <td className="hidden px-6 py-3.5 text-xs text-subtle sm:table-cell">{s.createdBy?.email || '—'}</td>
                    <td className="hidden px-6 py-3.5 sm:table-cell">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${PLAN_STYLES[s.org?.plan] || PLAN_STYLES.free}`}>
                        {s.org?.plan || 'free'}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 sm:px-6">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${STATUS_STYLES[s.status] || STATUS_STYLES.pending}`}>
                        {s.status}
                      </span>
                      {st.saved && (
                        <div role="status" className="mt-1 text-[10px] font-semibold text-brandLight">
                          {st.saved}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 sm:px-6">
                      {risk ? (
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${RISK_STYLES[risk] || RISK_STYLES.INCONCLUSIVE}`}>
                          {risk}
                        </span>
                      ) : (
                        <span className="text-xs text-body">—</span>
                      )}
                    </td>
                    <td className="hidden px-6 py-3.5 text-xs text-muted sm:table-cell">
                      {new Date(s.createdAt).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-3 py-3.5 sm:px-6">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openScan(s)}
                          className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-bold text-body transition-colors hover:border-lineStrong hover:text-heading"
                        >
                          View
                        </button>
                        <ConfirmAction
                          busy={st.busy === 'delete'}
                          onConfirm={() => del(s)}
                          confirmLabel="Confirm delete"
                          title="Delete this scan and its assets"
                          className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-bold text-muted transition-colors hover:border-sev-critical/35 hover:text-sev-critical"
                          armedClassName="rounded-lg border border-sev-critical bg-sev-critical px-2.5 py-1.5 text-[11px] font-bold text-[#1A0705]"
                        >
                          Delete
                        </ConfirmAction>
                      </div>
                    </td>
                  </tr>
                  {st.error && (
                    <tr className="border-b border-line bg-sev-critical/5">
                      <td colSpan={7} className="px-3 py-2 sm:px-6">
                        <InlineError onDismiss={() => patch(s.id, { error: undefined })}>{st.error}</InlineError>
                      </td>
                    </tr>
                  )}
                </Fragment>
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
