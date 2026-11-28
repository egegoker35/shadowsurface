'use client';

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

export default function PaymentRequests({ leads, onRefresh }: { leads: any[]; onRefresh: () => void }) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_admin_token') : null;

  const approve = async (lead: any) => {
    const res = await fetch('/api/admin/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ email: lead.email, plan: lead.plan }),
    });
    if (res.ok) onRefresh();
  };

  const del = async (id: string) => {
    const res = await fetch(`/api/leads?id=${id}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (res.ok) onRefresh();
  };

  return (
    <div className="bg-panel/80 border border-line rounded-lg overflow-hidden shadow-xl shadow-black/20">
      <div className="px-7 py-5 border-b border-line flex justify-between items-center">
        <div>
          <h3 className="text-lg font-bold text-heading">Payment Requests</h3>
          <p className="text-xs text-muted mt-0.5">{leads.length} total requests</p>
        </div>
        <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-warn/10 text-warn border border-warn/35">
          {leads.filter((l: any) => l.status === 'new' || l.status === 'pending').length} pending
        </span>
      </div>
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
              <tr><td colSpan={5} className="px-7 py-16 text-center text-muted">
                <div className="text-[26px] mb-3 opacity-40">📭</div>
                <p className="text-sm">No payment requests yet</p>
              </td></tr>
            )}
            {leads.map((l: any) => (
              <tr key={l.id} className="border-b border-line hover:bg-panelAlt/30 transition-colors">
                <td className="px-7 py-4">
                  <div className="font-semibold text-heading">{l.name || l.email}</div>
                  <div className="text-sev-low text-xs mt-0.5">{l.email}</div>
                </td>
                <td className="px-7 py-4">
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize border ${PLAN_STYLES[l.plan] || PLAN_STYLES.starter}`}>{l.plan}</span>
                </td>
                <td className="px-7 py-4">
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${STATUS_STYLES[l.status || 'new'] || STATUS_STYLES.new}`}>{(l.status || 'new').toUpperCase()}</span>
                </td>
                <td className="px-7 py-4 text-muted text-xs">{new Date(l.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                <td className="px-7 py-4">
                  <div className="flex gap-1.5 justify-end">
                    <button onClick={() => approve(l)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sev-low/10 hover:bg-brand/25 border border-sev-low/35 text-sev-low text-[11px] font-bold transition-colors">
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                      Approve
                    </button>
                    <button onClick={() => del(l.id)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sev-critical/10 hover:bg-sev-critical/20 border border-sev-critical/35 text-sev-critical text-[11px] font-bold transition-colors">
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
