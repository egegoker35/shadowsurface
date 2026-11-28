'use client';
import { Fragment } from 'react';
import Pagination from './Pagination';
import { ConfirmAction, InlineError } from '@/components/InlineAction';
import { useRowState, adminFetch } from './rowState';

const STATUS_STYLES: Record<string, string> = {
  new: 'bg-warn/10 text-warn border-warn/35',
  pending: 'bg-warn/10 text-warn border-warn/35',
  approved: 'bg-brand/10 text-brand border-brand/35',
  rejected: 'bg-sev-critical/10 text-sev-critical border-sev-critical/35',
};

const PLAN_STYLES: Record<string, string> = {
  free: 'bg-panelAlt/80 text-subtle border-line',
  starter: 'bg-info/10 text-info border-info/35',
  professional: 'bg-brand/10 text-brandLight border-brand/40',
  enterprise: 'bg-warn/10 text-warn border-warn/35',
};

/**
 * Leads are pricing-page enquiries, stored in their own table.
 *
 * Approving activates the plan on the customer's workspace (creating the account when the
 * address is new) and, when a password is generated, prints it under that row only — the
 * operator never loses the row they clicked to read a card at the top of the page.
 */
export default function LeadsTable({
  leads,
  total,
  page,
  pages,
  pageSize,
  onPage,
  onRefresh,
}: {
  leads: any[];
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  onPage: (p: number) => void;
  onRefresh: () => void;
}) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_admin_token') : null;
  const { state, patch, flash, run } = useRowState();

  const approve = (lead: any) =>
    run(
      lead.id,
      'approve',
      async () => {
        const d = await adminFetch(
          '/api/admin/approve',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: lead.email, plan: lead.plan }),
          },
          token
        );
        if (d?.tempPassword) {
          patch(lead.id, { temp: d.tempPassword });
          return 'Account created';
        }
        return 'Plan activated';
      },
      onRefresh
    );

  const del = (lead: any) =>
    run(
      lead.id,
      'delete',
      async () => {
        await adminFetch(`/api/admin/delete-lead?id=${encodeURIComponent(lead.id)}`, { method: 'DELETE' }, token);
        return 'Lead deleted';
      },
      onRefresh
    );

  const copy = (id: string, value: string) => {
    navigator.clipboard?.writeText(value);
    flash(id, 'Password copied');
  };

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
        <div className="flex items-baseline gap-2.5">
          <h3 className="text-sm font-semibold text-heading">Leads</h3>
          <span className="text-xs tabular-nums text-muted">
            {total} {total === 1 ? 'enquiry' : 'enquiries'}, newest first
          </span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-panelAlt/40 text-[10px] uppercase tracking-[0.12em] text-muted">
            <tr>
              <th className="px-3 py-3 font-semibold sm:px-6">Customer</th>
              <th className="px-3 py-3 font-semibold sm:px-6">Plan</th>
              <th className="px-3 py-3 font-semibold sm:px-6">Status</th>
              <th className="hidden px-6 py-3 font-semibold sm:table-cell">Date</th>
              <th className="px-3 py-3 text-right font-semibold sm:px-6">
                <span className="sr-only">Lead actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {leads.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-16 text-center text-sm text-muted sm:px-6">
                  No leads in this view.
                </td>
              </tr>
            )}
            {leads.map((l: any) => {
              const st = state[l.id] || {};
              const approved = l.status === 'approved';
              return (
                <Fragment key={l.id}>
                  <tr
                    className={`border-b border-line transition-colors hover:bg-panelAlt/25 ${
                      st.busy === 'delete' ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="px-3 py-3.5 sm:px-6">
                      <div className="font-semibold text-heading">{l.name || l.email}</div>
                      <div className="mt-0.5 text-xs text-brandLight">{l.email}</div>
                      {l.message && <div className="mt-1 max-w-xs truncate text-[10px] text-muted">{l.message}</div>}
                    </td>
                    <td className="px-3 py-3.5 sm:px-6">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${PLAN_STYLES[l.plan] || PLAN_STYLES.starter}`}>
                        {l.plan}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 sm:px-6">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLES[l.status || 'new'] || STATUS_STYLES.new}`}>
                        {(l.status || 'new').toUpperCase()}
                      </span>
                      {st.saved && (
                        <div role="status" className="mt-1 text-[10px] font-semibold text-brandLight">
                          {st.saved}
                        </div>
                      )}
                    </td>
                    <td className="hidden px-6 py-3.5 text-xs text-muted sm:table-cell">
                      {new Date(l.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                    </td>
                    <td className="px-3 py-3.5 sm:px-6">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => approve(l)}
                          disabled={approved || !!st.busy}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                            approved
                              ? 'cursor-not-allowed border-brand/25 text-brand/60'
                              : 'border-brand/35 bg-brand/10 text-brand hover:bg-brand/20'
                          } disabled:opacity-70`}
                        >
                          {st.busy === 'approve' ? 'Activating…' : approved ? 'Approved' : 'Approve'}
                        </button>
                        <ConfirmAction
                          busy={st.busy === 'delete'}
                          onConfirm={() => del(l)}
                          confirmLabel="Confirm delete"
                          title="Delete this lead"
                          className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-bold text-muted transition-colors hover:border-sev-critical/35 hover:text-sev-critical"
                          armedClassName="rounded-lg border border-sev-critical bg-sev-critical px-2.5 py-1.5 text-[11px] font-bold text-[#1A0705]"
                        >
                          Delete
                        </ConfirmAction>
                      </div>
                    </td>
                  </tr>

                  {(st.temp || st.error) && (
                    <tr className="border-b border-line bg-canvas/50">
                      <td colSpan={5} className="px-3 py-2.5 sm:px-6">
                        {st.error ? (
                          <InlineError onDismiss={() => patch(l.id, { error: undefined })}>{st.error}</InlineError>
                        ) : (
                          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-brand/35 bg-brand/10 px-3 py-2">
                            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-brand">
                              Password for {l.email}
                            </span>
                            <code className="rounded border border-line bg-canvas/70 px-2 py-0.5 font-mono text-xs text-heading">
                              {st.temp}
                            </code>
                            <button
                              type="button"
                              onClick={() => copy(l.id, st.temp!)}
                              className="text-[11px] font-bold text-brand underline underline-offset-2"
                            >
                              Copy
                            </button>
                            <span className="text-[10px] text-muted">Shown once — deliver it over a secure channel.</span>
                            <button
                              type="button"
                              onClick={() => patch(l.id, { temp: undefined })}
                              className="ml-auto text-[11px] text-subtle underline underline-offset-2 hover:text-heading"
                            >
                              Dismiss
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pages={pages} total={total} shown={pageSize} onPage={onPage} />
    </div>
  );
}
