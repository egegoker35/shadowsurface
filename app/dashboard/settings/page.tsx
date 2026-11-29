'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLiveRefresh } from '@/lib/useLiveRefresh';
import { authFetch, getToken } from '@/lib/session';

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [org, setOrg] = useState<any>(null);
  const [plan, setPlan] = useState<string>('free');
  const [planExpiresAt, setPlanExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_token') : null;

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwBusy(true);
    setPwMsg(null);
    try {
      const res = await authFetch('/api/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPwMsg({ tone: 'err', text: body.error || 'Could not change the password' });
      } else {
        setPwMsg({ tone: 'ok', text: 'Password updated. Use the new one the next time you sign in.' });
        setCurrentPw('');
        setNewPw('');
      }
    } catch {
      setPwMsg({ tone: 'err', text: 'Could not reach the server. Try again.' });
    } finally {
      setPwBusy(false);
    }
  };

  const load = useCallback(async () => {
    if (!token) { router.replace('/login'); return; }
    try {
      const res = await authFetch('/api/dashboard');
      if (!res.ok) throw new Error('Could not load settings');
      const d = await res.json();
      setUser(d.user);
      setOrg(d.organization);
      setPlan(d.plan || 'free');
      setPlanExpiresAt(d.planExpiresAt || null);
    } catch {
      // Keep whatever was rendered before; the plan line simply stays as it was.
    } finally {
      setLoading(false);
    }
  }, [token, router]);

  useEffect(() => { load(); }, [load]);
  // Shows a plan that was granted or renewed from the admin console without a reload.
  useLiveRefresh(load);

  const endedOn = planExpiresAt ? new Date(planExpiresAt) : null;
  const lapsed = !!endedOn && endedOn.getTime() <= Date.now() && (org?.plan || 'free') !== 'free';

  if (loading) return <div className="min-h-screen bg-canvas pt-20 px-4 max-w-3xl mx-auto"><p className="text-subtle">Loading...</p></div>;
  if (!user) return <div className="min-h-screen bg-canvas pt-20 px-4 max-w-3xl mx-auto"><p className="text-subtle">Not authenticated</p></div>;

  return (
    <div className="max-w-3xl mx-auto pt-20 pb-20 px-4">
      <h1 className="text-2xl font-bold mb-6">Settings</h1>

      <div className="bg-panel border border-line rounded-xl p-6 mb-6">
        <h2 className="text-lg font-semibold mb-4">Account</h2>
        <div className="space-y-3 text-sm">
          <div className="flex justify-between border-b border-line pb-2"><span className="text-subtle">Email</span><span className="text-heading">{user.email}</span></div>
          <div className="flex justify-between border-b border-line pb-2"><span className="text-subtle">User ID</span><span className="text-body font-mono">{user.id}</span></div>
          <div className="flex justify-between pt-1"><span className="text-subtle">Role</span><span className="text-heading capitalize">{user.role || 'user'}</span></div>
        </div>
      </div>

      <div className="bg-panel border border-line rounded-xl p-6 mb-6">
        <h2 className="text-lg font-semibold mb-1">Password</h2>
        <p className="mb-4 text-xs text-subtle">
          If you signed in with a temporary password from your administrator, replace it here. The
          temporary one keeps working until you do.
        </p>
        <form onSubmit={changePassword} className="space-y-3">
          <div>
            <label htmlFor="current-password" className="mb-1 block text-[11px] uppercase tracking-[0.08em] text-subtle">
              Current password
            </label>
            <input
              id="current-password"
              type="password"
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value)}
              required
              autoComplete="current-password"
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-heading focus:border-brand/60 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-password" className="mb-1 block text-[11px] uppercase tracking-[0.08em] text-subtle">
              New password
            </label>
            <input
              id="new-password"
              type="password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-heading focus:border-brand/60 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-subtle">At least 8 characters with one letter and one number.</p>
          </div>
          {pwMsg && (
            <p
              role={pwMsg.tone === 'err' ? 'alert' : 'status'}
              className={`rounded-lg border px-3 py-2 text-xs ${
                pwMsg.tone === 'err'
                  ? 'border-sev-critical/35 bg-sev-critical/10 text-sev-critical'
                  : 'border-brand/35 bg-brand/10 text-brand'
              }`}
            >
              {pwMsg.text}
            </p>
          )}
          <button
            type="submit"
            disabled={pwBusy}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6] disabled:opacity-50"
          >
            {pwBusy ? 'Saving...' : 'Change password'}
          </button>
        </form>
      </div>

      <div className="bg-panel border border-line rounded-xl p-6 mb-6">
        <h2 className="text-lg font-semibold mb-4">Organization</h2>
        <div className="space-y-3 text-sm">
          <div className="flex justify-between border-b border-line pb-2"><span className="text-subtle">Name</span><span className="text-heading">{org?.name || '-'}</span></div>
          <div className="flex justify-between border-b border-line pb-2"><span className="text-subtle">Plan</span><span className="px-2 py-0.5 rounded text-xs bg-brand/12 text-brand uppercase font-bold">{plan}</span></div>
          {endedOn && (
            <div className="flex justify-between border-b border-line pb-2"><span className="text-subtle">Billing period ends</span><span className={lapsed ? 'text-sev-critical' : 'text-heading'}>{endedOn.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</span></div>
          )}
          <div className="flex justify-between pt-1"><span className="text-subtle">Org ID</span><span className="text-body font-mono">{org?.id || '-'}</span></div>
        </div>
        {lapsed && (
          <div className="mt-4 rounded-lg border border-warn/35 bg-warn/10 px-4 py-3 text-xs text-warn">
            Your {org?.plan} period ended on {endedOn!.toLocaleDateString('en-US')}. The workspace is on the free tier until it is renewed from the pricing page.
          </div>
        )}
      </div>

      <div className="bg-panel border border-line rounded-xl p-6">
        <h2 className="text-lg font-semibold mb-4 text-sev-critical">Danger Zone</h2>
        <p className="text-sm text-subtle mb-4">Contact support to delete your account or transfer ownership.</p>
        <a href="/contact" className="inline-block px-4 py-2 rounded-lg bg-sev-critical/20 text-sev-critical border border-sev-critical/35 hover:bg-sev-critical/20 text-sm font-semibold transition-colors">Request Account Deletion</a>
      </div>
    </div>
  );
}
