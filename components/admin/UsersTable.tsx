'use client';
import { Fragment, useState } from 'react';
import Pagination from './Pagination';
import { ConfirmAction, Spinner } from '@/components/InlineAction';
import { useRowState, adminFetch } from './rowState';
import { effectivePlan, planNeedsChange } from '@/lib/plans';

const PLAN_STYLES: Record<string, string> = {
  free: 'bg-panelAlt/80 text-subtle border-line',
  starter: 'bg-info/10 text-info border-info/35',
  professional: 'bg-brand/10 text-brandLight border-brand/40',
  enterprise: 'bg-warn/10 text-warn border-warn/35',
};

const PLANS: Array<{ id: string; label: string }> = [
  { id: 'free', label: 'Free' },
  { id: 'starter', label: 'Starter' },
  { id: 'professional', label: 'Professional' },
  { id: 'enterprise', label: 'Enterprise' },
];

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

const BTN = 'rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors disabled:cursor-not-allowed';
const BTN_IDLE = 'border-line bg-canvas/60 text-muted hover:border-lineStrong hover:text-heading';
const BTN_ON = 'border-brand/45 bg-brand/15 text-brandLight';

export default function UsersTable({
  users,
  total,
  page,
  pages,
  pageSize,
  onPage,
  onRefresh,
  onClear,
}: {
  users: any[];
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  onPage: (p: number) => void;
  onRefresh: () => void;
  onClear?: () => void;
}) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_admin_token') : null;
  const { state, patch, flash, run } = useRowState();
  const [openId, setOpenId] = useState<string | null>(null);

  const applyPlan = (u: any, plan: string) =>
    run(
      u.id,
      `plan:${plan}`,
      async () => {
        // Compare against the effective plan, not the stored one: an expired subscription
        // still stores "professional", and comparing raw values made the console answer
        // "Already on this plan" without renewing anything.
        if (!planNeedsChange(u.org, plan)) return 'Already on this plan';
        await adminFetch(
          '/api/admin/upgrade',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: u.id, plan }),
          },
          token
        );
        return `${plan} applied`;
      },
      onRefresh
    );

  const setRole = (u: any, role: string) =>
    run(
      u.id,
      `role:${role}`,
      async () => {
        await adminFetch(
          '/api/admin/update-role',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: u.id, role }),
          },
          token
        );
        return role === 'client' ? 'Now read-only' : 'Can scan again';
      },
      onRefresh
    );

  const toggleDomains = (u: any) =>
    run(
      u.id,
      'domains',
      async () => {
        const next = !u.org?.requireDomainVerification;
        await adminFetch(
          '/api/admin/toggle-verification',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orgId: u.orgId, enabled: next }),
          },
          token
        );
        return next ? 'Verified domains only' : 'Any domain allowed';
      },
      onRefresh
    );

  const resetPassword = (u: any) =>
    run(u.id, 'password', async () => {
      const d = await adminFetch(
        '/api/admin/reset-password',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: u.id }),
        },
        token
      );
      if (!d.tempPassword) throw new Error('The API did not return a temporary password.');
      patch(u.id, { temp: d.tempPassword });
      return 'Temporary password issued';
    });

  const del = (u: any) =>
    run(
      u.id,
      'delete',
      async () => {
        await adminFetch(`/api/admin/delete-user?id=${u.id}`, { method: 'DELETE' }, token);
        return 'Account deleted';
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
          <h3 className="text-sm font-semibold text-heading">Accounts</h3>
          <span className="text-xs tabular-nums text-muted">
            {total} {total === 1 ? 'account' : 'accounts'}
          </span>
        </div>
        {pages > 1 && (
          <span className="text-[11px] tabular-nums text-muted">
            Page {page} of {pages}
          </span>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-panelAlt/40 text-[10px] uppercase tracking-[0.12em] text-muted">
            <tr>
              <th className="px-3 py-3 font-semibold sm:px-6">User</th>
              <th className="px-3 py-3 font-semibold sm:px-6">Role</th>
              <th className="hidden px-6 py-3 font-semibold sm:table-cell">Plan</th>
              <th className="hidden px-6 py-3 font-semibold sm:table-cell">Verified</th>
              <th className="hidden px-6 py-3 font-semibold sm:table-cell">Joined</th>
              <th className="px-3 py-3 text-right font-semibold sm:px-6">
                <span className="sr-only">Account actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-12 text-center sm:px-6">
                  <p className="text-sm text-muted">No accounts match this search.</p>
                  {onClear && (
                    <button
                      type="button"
                      onClick={onClear}
                      className="mt-3 rounded-lg border border-line px-3 py-1.5 text-[11px] font-bold text-body transition-colors hover:border-lineStrong hover:text-heading"
                    >
                      Clear search
                    </button>
                  )}
                </td>
              </tr>
            )}
            {users.map((u: any) => {
              const st = state[u.id] || {};
              const eff = effectivePlan(u.org);
              const rawPlan = u.org?.plan || 'free';
              const expiry = planState(u.org);
              const open = openId === u.id;
              const panelId = `user-actions-${u.id}`;
              return (
                <Fragment key={u.id}>
                  <tr
                    className={`border-b border-line transition-colors ${
                      open ? 'bg-panelAlt/40' : 'hover:bg-panelAlt/25'
                    } ${st.busy === 'delete' ? 'opacity-60' : ''}`}
                  >
                    <td className="px-3 py-3.5 sm:px-6">
                      <div className="flex items-center gap-2.5 sm:gap-3">
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${avatarColor(u.email)} text-[11px] font-bold text-white`}>
                          {initials(u.email)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="max-w-[120px] truncate font-semibold text-heading sm:max-w-none">{u.email}</span>
                            <span
                              className={`sm:hidden ${u.verified ? 'text-brand' : 'text-muted'}`}
                              title={u.verified ? 'Verified' : 'Unverified'}
                              aria-label={u.verified ? 'Verified' : 'Unverified'}
                            >
                              {u.verified ? '✓' : '·'}
                            </span>
                          </div>
                          <div className="font-mono text-[10px] text-muted">{u.id.slice(0, 8)}</div>
                          <div className="mt-0.5 text-[10px] capitalize text-muted sm:hidden">
                            {eff}
                            {expiry ? ` · ${rawPlan !== eff ? `${rawPlan} ` : ''}${expiry.text}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 sm:px-6">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          u.role === 'admin'
                            ? 'border-brand/40 bg-brand/10 text-brandLight'
                            : u.role === 'client'
                              ? 'border-info/35 bg-info/10 text-info'
                              : 'border-line bg-panelAlt text-subtle'
                        }`}
                      >
                        {u.role === 'admin' ? 'ADMIN' : u.role === 'client' ? 'READ-ONLY' : 'USER'}
                      </span>
                    </td>
                    <td className="hidden px-6 py-3.5 sm:table-cell">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${PLAN_STYLES[eff] || PLAN_STYLES.free}`}>
                        {eff}
                      </span>
                      {expiry && (
                        <div className={`mt-1 text-[10px] ${expiry.tone}`}>
                          {rawPlan !== eff && rawPlan !== 'free' ? `${rawPlan} · ${expiry.text}` : expiry.text}
                        </div>
                      )}
                    </td>
                    <td className="hidden px-6 py-3.5 sm:table-cell">
                      <span className={`text-xs font-semibold ${u.verified ? 'text-brand' : 'text-muted'}`}>
                        {u.verified ? 'Verified' : 'Unverified'}
                      </span>
                    </td>
                    <td className="hidden px-6 py-3.5 text-xs text-muted sm:table-cell">
                      {new Date(u.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                    </td>
                    <td className="px-3 py-3.5 text-right sm:px-6">
                      <button
                        type="button"
                        onClick={() => setOpenId(open ? null : u.id)}
                        aria-expanded={open}
                        aria-controls={panelId}
                        aria-label="Manage"
                        title="Manage account"
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors sm:px-2.5 ${
                          open
                            ? 'border-brand/40 bg-brand/10 text-brandLight'
                            : 'border-line text-body hover:border-lineStrong hover:text-heading'
                        }`}
                      >
                        <span className="hidden sm:inline">Manage</span>
                        <svg
                          className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`}
                          viewBox="0 0 20 20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2}
                          aria-hidden="true"
                        >
                          <path d="M5 7.5 10 12.5 15 7.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    </td>
                  </tr>

                  {open && (
                    <tr id={panelId} className="border-b border-line bg-canvas/50">
                      <td colSpan={6} className="px-3 pb-5 pt-1 sm:px-6">
                        <div className="rounded-xl border border-line bg-panel/70">
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2.5">
                            <div className="flex min-w-0 items-center gap-2 text-[11px]">
                              <span className="font-semibold text-heading">{u.email}</span>
                              <span className="text-muted">/</span>
                              <span className="text-muted">Manage account</span>
                            </div>
                            <div className="flex items-center gap-3">
                              {st.saved && (
                                <span role="status" className="text-[11px] font-semibold text-brandLight">
                                  {st.saved}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setOpenId(null)}
                                className="rounded-md border border-line px-2 py-1 text-[11px] font-semibold text-muted transition-colors hover:text-heading"
                              >
                                Close
                              </button>
                            </div>
                          </div>

                          {st.error && (
                            <div role="alert" className="border-b border-line bg-sev-critical/5 px-4 py-2.5 text-[11px] text-sev-critical">
                              {st.error}
                            </div>
                          )}

                          <div className="grid gap-5 p-4 md:grid-cols-3">
                            <section>
                              <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Plan</h4>
                              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                                Sets a 30-day period from today. Applies to every member of the workspace.
                              </p>
                              <div className="mt-3 grid grid-cols-2 gap-1.5">
                                {PLANS.map((p) => {
                                  const on = eff === p.id;
                                  return (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onClick={() => applyPlan(u, p.id)}
                                      disabled={!!st.busy}
                                      aria-pressed={on}
                                      className={`${BTN} inline-flex items-center justify-center gap-1.5 ${on ? BTN_ON : BTN_IDLE}`}
                                    >
                                      {st.busy === `plan:${p.id}` && <Spinner />}
                                      {p.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </section>

                            <section>
                              <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Access</h4>
                              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                                Read-only accounts can open reports but cannot start scans.
                              </p>
                              {u.role === 'admin' ? (
                                <p className="mt-3 rounded-lg border border-line bg-canvas/60 px-2.5 py-2 text-[11px] text-body">
                                  Administrator — the role is fixed for this account.
                                </p>
                              ) : (
                                <div className="mt-3 grid grid-cols-2 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setRole(u, 'user')}
                                    disabled={!!st.busy}
                                    aria-pressed={u.role !== 'client'}
                                    className={`${BTN} inline-flex items-center justify-center gap-1.5 ${u.role !== 'client' ? BTN_ON : BTN_IDLE}`}
                                  >
                                    {st.busy === 'role:user' && <Spinner />}
                                    Editor
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRole(u, 'client')}
                                    disabled={!!st.busy}
                                    aria-pressed={u.role === 'client'}
                                    className={`${BTN} inline-flex items-center justify-center gap-1.5 ${u.role === 'client' ? BTN_ON : BTN_IDLE}`}
                                  >
                                    {st.busy === 'role:client' && <Spinner />}
                                    Read-only
                                  </button>
                                </div>
                              )}
                              {u.orgId && (
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={!!u.org?.requireDomainVerification}
                                  onClick={() => toggleDomains(u)}
                                  disabled={!!st.busy}
                                  className={`mt-1.5 flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                                    u.org?.requireDomainVerification
                                      ? 'border-brand/40 bg-brand/10'
                                      : 'border-line bg-canvas/60 hover:border-lineStrong'
                                  }`}
                                >
                                  <span className="text-[11px] font-semibold text-body">
                                    {st.busy === 'domains' ? 'Saving…' : 'Verified domains only'}
                                  </span>
                                  <span
                                    className={`flex h-4 w-8 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                                      u.org?.requireDomainVerification ? 'bg-brand' : 'bg-lineStrong'
                                    }`}
                                  >
                                    <span
                                      className={`h-3 w-3 rounded-full bg-[#04140C] transition-transform ${
                                        u.org?.requireDomainVerification ? 'translate-x-4' : 'translate-x-0'
                                      }`}
                                    />
                                  </span>
                                </button>
                              )}
                            </section>

                            <section>
                              <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Security</h4>
                              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                                Issues a one-time password. The current password stops working immediately.
                              </p>
                              <button
                                type="button"
                                onClick={() => resetPassword(u)}
                                disabled={!!st.busy}
                                className={`${BTN} mt-3 inline-flex w-full items-center justify-center gap-1.5 border-line bg-panelAlt/60 text-heading hover:border-lineStrong hover:bg-panelAlt`}
                              >
                                {st.busy === 'password' && <Spinner />}
                                {st.busy === 'password' ? 'Issuing…' : 'Issue temporary password'}
                              </button>
                              {st.temp && (
                                <div className="mt-2 rounded-lg border border-brand/35 bg-brand/10 p-2.5">
                                  <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-brand">Shown once</div>
                                  <div className="mt-1.5 flex items-center gap-2">
                                    <code className="min-w-0 flex-1 truncate rounded border border-line bg-canvas/70 px-2 py-1 font-mono text-xs text-heading">
                                      {st.temp}
                                    </code>
                                    <button
                                      type="button"
                                      onClick={() => copy(u.id, st.temp!)}
                                      className="shrink-0 text-[11px] font-bold text-brand underline underline-offset-2"
                                    >
                                      Copy
                                    </button>
                                  </div>
                                </div>
                              )}
                            </section>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5">
                            <ConfirmAction
                              busy={st.busy === 'delete'}
                              onConfirm={() => del(u)}
                              confirmLabel="Click again to delete"
                              title="Delete this account"
                              className="rounded-lg border border-sev-critical/35 px-2.5 py-1.5 text-[11px] font-bold text-sev-critical hover:bg-sev-critical/20"
                              armedClassName="rounded-lg border border-sev-critical bg-sev-critical px-2.5 py-1.5 text-[11px] font-bold text-[#1A0705]"
                            >
                              Delete account
                            </ConfirmAction>
                            <p className="text-[10px] text-muted">Scans stay in the database for audit.</p>
                          </div>
                        </div>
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
