'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLiveRefresh } from '@/lib/useLiveRefresh';

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [org, setOrg] = useState<any>(null);
  const [plan, setPlan] = useState<string>('free');
  const [planExpiresAt, setPlanExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_token') : null;

  const load = useCallback(async () => {
    if (!token) { router.replace('/login'); return; }
    try {
      const res = await fetch('/api/dashboard', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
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
