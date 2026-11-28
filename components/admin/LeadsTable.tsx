'use client';
import { useState } from 'react';
import Pagination from './Pagination';

const STATUS_STYLES: Record<string, string> = {
  new: 'bg-warn/10 text-warn border-warn/35',
  pending: 'bg-warn/10 text-warn border-warn/35',
  approved: 'bg-sev-low/10 text-sev-low border-sev-low/35',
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
 * The old Payments tab rendered Payment rows but wired its buttons to the leads
 * endpoints, so "Approve" created a lead upgrade for an address that had already paid
 * and "Delete" removed nothing. Leads and payments are now separate, and each table
 * talks to the endpoint that owns its rows.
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
  const [notice, setNotice] = useState('');
  const [tempCred, setTempCred] = useState<{ email: string; password: string } | null>(null);

  const approve = async (lead: any) => {
    if (!confirm(`Activate the ${lead.plan} plan for ${lead.email}?`)) return;
    setNotice('');
    const res = await fetch('/api/admin/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ email: lead.email, plan: lead.plan }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice(d.error || 'Approval failed.');
      return;
    }
    if (d.tempPassword) setTempCred({ email: lead.email, password: d.tempPassword });
    else setNotice(`Plan activated for the existing account ${lead.email}.`);
    onRefresh();
  };

  const del = async (id: string) => {
    if (!confirm('Delete this lead?')) return;
    setNotice('');
    const res = await fetch(`/api/admin/delete-lead?id=${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) onRefresh();
    else {
      const d = await res.json().catch(() => ({}));
      setNotice(d.error || 'Delete failed.');
    }
  };

  return (
    <div className="bg-panel/80 border border-line rounded-2xl overflow-hidden shadow-xl shadow-black/20">
      <div className="px-7 py-5 border-b border-line flex justify-between items-center">
        <div>
          <h3 className="text-lg font-bold text-heading">Leads</h3>
          <p className="text-xs text-muted mt-0.5">Pricing enquiries, newest first</p>
        </div>
        <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-warn/10 text-warn border border-warn/35">
          {total} total
        </span>
      </div>
      {tempCred && (
        <div className="mx-7 mt-5 rounded-xl border border-sev-low/35 bg-sev-low/10 px-4 py-3">
          <div className="text-sm font-semibold text-sev-low">Account created for {tempCred.email}</div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <code className="font-mono text-heading bg-canvas/70 border border-line px-2.5 py-1 rounded text-sm">{tempCred.password}</code>
            <button onClick={() => navigator.clipboard?.writeText(tempCred.password)} className="text-[11px] font-bold text-sev-low hover:text-sev-low underline underline-offset-2">
              Copy
            </button>
            <button onClick={() => setTempCred(null)} className="text-[11px] text-subtle hover:text-heading underline underline-offset-2">
              Dismiss
            </button>
          </div>
          <p className="text-[11px] text-muted mt-1.5">Temporary password, shown once. Send it to the customer with the login page link.</p>
        </div>
      )}
      {notice && (
        <div className="mx-7 mt-5 rounded-xl border border-lineStrong bg-panelAlt/60 px-4 py-2.5 text-xs text-body">{notice}</div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-[11px] text-muted uppercase tracking-wider bg-canvas/60 border-b border-line">
            <tr>
              <th className="px-7 py-3.5 font-semibold">Customer</th>
              <th className="px-7 py-3.5 font-semibold">Plan</th>
              <th className="px-7 py-3.5 font-semibold">Status</th>
              <th className="px-7 py-3.5 font-semibold">Date</th>
              <th className="px-7 py-3.5 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {leads.length === 0 && (
              <tr>
                <td colSpan={5} className="px-7 py-16 text-center text-muted text-sm">
                  No leads yet.
                </td>
              </tr>
            )}
            {leads.map((l: any) => (
              <tr key={l.id} className="border-b border-line hover:bg-panelAlt/30 transition-colors">
                <td className="px-7 py-4">
                  <div className="font-semibold text-heading">{l.name || l.email}</div>
                  <div className="text-sev-low text-xs mt-0.5">{l.email}</div>
                  {l.message && <div className="text-[11px] text-muted mt-1 max-w-xs truncate">{l.message}</div>}
                </td>
                <td className="px-7 py-4">
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize border ${PLAN_STYLES[l.plan] || PLAN_STYLES.starter}`}>
                    {l.plan}
                  </span>
                </td>
                <td className="px-7 py-4">
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${STATUS_STYLES[l.status || 'new'] || STATUS_STYLES.new}`}>
                    {(l.status || 'new').toUpperCase()}
                  </span>
                </td>
                <td className="px-7 py-4 text-muted text-xs">
                  {new Date(l.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                </td>
                <td className="px-7 py-4">
                  <div className="flex gap-1.5 justify-end">
                    <button
                      onClick={() => approve(l)}
                      disabled={l.status === 'approved'}
                      className="px-3.5 py-1.5 rounded-lg bg-sev-low/10 hover:bg-sev-low/20 disabled:opacity-40 disabled:cursor-not-allowed border border-sev-low/35 text-sev-low text-[11px] font-bold transition-colors"
                    >
                      {l.status === 'approved' ? 'Approved' : 'Approve'}
                    </button>
                    <button
                      onClick={() => del(l.id)}
                      className="px-3.5 py-1.5 rounded-lg bg-sev-critical/10 hover:bg-sev-critical/20 border border-sev-critical/35 text-sev-critical text-[11px] font-bold transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pages={pages} total={total} shown={pageSize} onPage={onPage} />
    </div>
  );
}
