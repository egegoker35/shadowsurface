'use client';
import { useState } from 'react';
import Pagination from './Pagination';

const PLAN_STYLES: Record<string, string> = {
  free: 'bg-panelAlt/80 text-subtle border-line',
  starter: 'bg-info/10 text-info border-info/35',
  professional: 'bg-brand/10 text-brandLight border-brand/40',
  enterprise: 'bg-warn/10 text-warn border-warn/35',
};

// Deep tones only: avatar initials are white, so each chip has to clear 4.5:1.
const AVATAR_COLORS = ['bg-[#1D4ED8]', 'bg-[#2C5A7C]', 'bg-[#8A5A12]', 'bg-[#0F6B4F]', 'bg-[#6B3F73]', 'bg-[#4A5568]'];

function initials(email: string) {
  const name = (email || '?').split('@')[0].replace(/[^a-zA-Z0-9]/g, ' ').trim().split(/\s+/);
  return ((name[0]?.[0] || '?') + (name[1]?.[0] || '')).toUpperCase() || '?';
}

function avatarColor(email: string) {
  let h = 0;
  for (let i = 0; i < (email || '').length; i++) h = (h * 31 + email.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

function planState(org: any) {
  if (!org?.planExpiresAt || (org?.plan || 'free') === 'free') return null;
  const days = Math.ceil((new Date(org.planExpiresAt).getTime() - Date.now()) / 86400000);
  if (days < 0) return { text: `expired ${Math.abs(days)}d ago`, tone: 'text-sev-critical' };
  if (days <= 7) return { text: `${days}d left`, tone: 'text-warn' };
  return { text: `${days}d left`, tone: 'text-muted' };
}

export default function UsersTable({
  users,
  total,
  page,
  pages,
  pageSize,
  onPage,
  onRefresh,
}: {
  users: any[];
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

  const call = async (url: string, init: RequestInit) => {
    setNotice('');
    const res = await fetch(url, init);
    if (res.ok) onRefresh();
    else {
      const d = await res.json().catch(() => ({}));
      setNotice(d.error || 'The action failed.');
    }
  };

  const resetPassword = async (u: any) => {
    if (!confirm(`Issue a temporary password for ${u.email}? Their current password stops working immediately.`)) return;
    setNotice('');
    const res = await fetch('/api/admin/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ userId: u.id }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice(d.error || 'Password reset failed.');
      return;
    }
    setTempCred({ email: d.email || u.email, password: d.tempPassword });
  };

  const upgrade = (userId: string, plan: string) =>
    call('/api/admin/upgrade', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ userId, plan }),
    });

  const del = (userId: string) => {
    if (!confirm('Delete this account? Their scans stay in the database for audit.')) return;
    call(`/api/admin/delete-user?id=${userId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  };

  const toggleOwnership = (orgId: string, enabled: boolean) =>
    call('/api/admin/toggle-verification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orgId, enabled }),
    });

  const setRole = (userId: string, role: string) =>
    call('/api/admin/update-role', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ userId, role }),
    });

  return (
    <div className="bg-panel/80 border border-line rounded-2xl overflow-hidden shadow-xl shadow-black/20">
      <div className="px-7 py-5 border-b border-line flex justify-between items-center">
        <div>
          <h3 className="text-lg font-bold text-heading">Users</h3>
          <p className="text-xs text-muted mt-0.5">{total} account(s) match this view</p>
        </div>
        <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-panelAlt/80 text-body border border-line">
          {total} total
        </span>
      </div>
      {tempCred && (
        <div className="mx-7 mt-5 rounded-xl border border-sev-low/35 bg-sev-low/10 px-4 py-3">
          <div className="text-sm font-semibold text-sev-low">Temporary password for {tempCred.email}</div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <code className="font-mono text-heading bg-canvas/70 border border-line px-2.5 py-1 rounded text-sm">{tempCred.password}</code>
            <button
              onClick={() => navigator.clipboard?.writeText(tempCred.password)}
              className="text-[11px] font-bold text-sev-low hover:text-sev-low underline underline-offset-2"
            >
              Copy
            </button>
            <button onClick={() => setTempCred(null)} className="text-[11px] text-subtle hover:text-heading underline underline-offset-2">
              Dismiss
            </button>
          </div>
          <p className="text-[11px] text-muted mt-1.5">Shown once and stored only as a hash. Deliver it over a secure channel.</p>
        </div>
      )}
      {notice && (
        <div className="mx-7 mt-5 rounded-xl border border-sev-critical/35 bg-sev-critical/10 px-4 py-2.5 text-xs text-sev-critical">{notice}</div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-[11px] text-muted uppercase tracking-wider bg-canvas/60 border-b border-line">
            <tr>
              <th className="px-7 py-3.5 font-semibold">User</th>
              <th className="px-7 py-3.5 font-semibold">Role</th>
              <th className="px-7 py-3.5 font-semibold">Plan</th>
              <th className="px-7 py-3.5 font-semibold">Verified</th>
              <th className="px-7 py-3.5 font-semibold">Joined</th>
              <th className="px-7 py-3.5 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 && (
              <tr>
                <td colSpan={6} className="px-7 py-16 text-center text-muted text-sm">
                  No accounts match this search.
                </td>
              </tr>
            )}
            {users.map((u: any) => {
              const state = planState(u.org);
              return (
                <tr key={u.id} className="border-b border-line hover:bg-panelAlt/30 transition-colors">
                  <td className="px-7 py-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-full ${avatarColor(u.email)} flex items-center justify-center text-xs font-bold text-heading shrink-0`}>
                        {initials(u.email)}
                      </div>
                      <div>
                        <div className="font-semibold text-heading">{u.email}</div>
                        <div className="text-[11px] text-muted font-mono">{u.id.slice(0, 8)}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-7 py-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                        u.role === 'admin'
                          ? 'bg-brand/10 text-brandLight border-brand/40'
                          : u.role === 'client'
                            ? 'bg-info/10 text-info border-info/35'
                            : 'bg-panelAlt text-subtle border-line'
                      }`}
                    >
                      {u.role === 'admin' ? 'ADMIN' : u.role === 'client' ? 'READ-ONLY' : 'USER'}
                    </span>
                  </td>
                  <td className="px-7 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize border ${PLAN_STYLES[u.org?.plan] || PLAN_STYLES.free}`}>
                      {u.org?.plan || 'free'}
                    </span>
                    {state && <div className={`text-[10px] mt-1 ${state.tone}`}>{state.text}</div>}
                  </td>
                  <td className="px-7 py-4">
                    <span className={`text-xs font-semibold ${u.verified ? 'text-sev-low' : 'text-muted'}`}>
                      {u.verified ? 'Verified' : 'Unverified'}
                    </span>
                  </td>
                  <td className="px-7 py-4 text-muted text-xs">
                    {new Date(u.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                  </td>
                  <td className="px-7 py-4">
                    <div className="flex gap-1.5 justify-end items-center">
                      {['free', 'starter', 'professional', 'enterprise'].map((p) => (
                        <button
                          key={p}
                          onClick={() => upgrade(u.id, p)}
                          title={`Set plan: ${p} (one billing period)`}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors capitalize ${
                            u.org?.plan === p
                              ? 'bg-sev-low/20 text-sev-low border-sev-low/35'
                              : 'bg-panelAlt/80 text-muted border-line hover:bg-panelAlt hover:text-body'
                          }`}
                        >
                          {p.slice(0, 3)}
                        </button>
                      ))}
                      <button
                        onClick={() => resetPassword(u)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-info/35 text-info hover:bg-info/20 transition-colors"
                        title="Issue a temporary password"
                      >
                        Reset PW
                      </button>
                      {u.role !== 'admin' && (
                        <button
                          onClick={() => setRole(u.id, u.role === 'client' ? 'user' : 'client')}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-sev-high/35 text-sev-high hover:bg-sev-high/20 transition-colors"
                          title={u.role === 'client' ? 'Allow this account to start scans again' : 'Make read-only: can view reports, cannot start scans'}
                        >
                          {u.role === 'client' ? 'Editor' : 'Read-only'}
                        </button>
                      )}
                      {u.orgId && (
                        <button
                          onClick={() => toggleOwnership(u.orgId, !u.org?.requireDomainVerification)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                            u.org?.requireDomainVerification
                              ? 'border-sev-low/35 text-sev-low bg-sev-low/10'
                              : 'border-line text-muted hover:text-body'
                          }`}
                          title="Only allow scans of domains this organization has verified with a DNS TXT record"
                        >
                          {u.org?.requireDomainVerification ? 'Verified-only' : 'Any domain'}
                        </button>
                      )}
                      <button
                        onClick={() => del(u.id)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-sev-critical/35 text-sev-critical hover:bg-sev-critical/20 transition-colors"
                        title="Delete account"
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
      <Pagination page={page} pages={pages} total={total} shown={pageSize} onPage={onPage} />
    </div>
  );
}
