'use client';
import { useEffect, useState } from 'react';
import { useLiveRefresh } from '@/lib/useLiveRefresh';
import { authFetch, getToken } from '@/lib/session';

export default function TeamPage() {
  const [invites, setInvites] = useState<any[]>([]);
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [inviteNotice, setInviteNotice] = useState('');
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_token') : null;

  const fetchInvites = async () => {
    const res = await authFetch('/api/invites');
    if (res.ok) setInvites((await res.json()).invites || []);
  };

  useEffect(() => { if (token) fetchInvites(); }, [token]);
  useLiveRefresh(fetchInvites);

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setInviteError('');
    const res = await authFetch('/api/invites', { method: 'POST', headers: { 'Content-Type': 'application/json', }, body: JSON.stringify({ email }) });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      setEmail('');
      setInviteNotice(
        data.emailSent
          ? 'Invitation emailed. The link is also below if you want to send it yourself.'
          : 'Invitation created, but the email could not be sent — copy the link below and share it directly.',
      );
      fetchInvites();
    } else {
      // Seat limits and duplicate invitations are rejected here; without this the form
      // silently did nothing and the user had no idea why.
      const data = await res.json().catch(() => ({}));
      setInviteError(data.error || 'Could not send the invitation.');
    }
    setSending(false);
  };

  const del = async (id: string) => {
    await authFetch(`/api/invites?id=${id}`, { method: 'DELETE', headers: { } });
    fetchInvites();
  };

  const copyLink = (link: string) => {
    navigator.clipboard.writeText(window.location.origin + link);
    setCopied(link);
    setTimeout(() => setCopied(''), 2000);
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Team Management</h1>
        <p className="text-subtle text-sm mt-1">Invite colleagues and manage access to your organization.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <div className="bg-panel border border-line rounded-xl p-6">
            <h2 className="text-lg font-semibold mb-1">Invite Member</h2>
            <p className="text-xs text-muted mb-4">
              We email a single-use invitation link (valid for 7 days) to your teammate. It is also shown here in case
              you would rather send it yourself.
            </p>
            <form onSubmit={invite} className="space-y-3">
              <div>
                <label className="block text-xs text-subtle mb-1.5">Email Address</label>
                <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="colleague@company.com" required className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-heading text-sm focus:outline-none focus:ring-2 focus:ring-brand/35" />
              </div>
              <button type="submit" disabled={sending} className="w-full py-2.5 rounded-lg bg-brand hover:bg-[#3EE0A6] disabled:opacity-50 text-[#04140C] font-semibold text-sm transition-colors">
                {sending ? 'Creating...' : 'Create Invite Link'}
              </button>
            </form>
            {inviteError && <p className="mt-3 text-xs text-sev-critical leading-relaxed">{inviteError}</p>}
            {inviteNotice && !inviteError && <p className="mt-3 text-xs text-muted leading-relaxed">{inviteNotice}</p>}
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="bg-panel border border-line rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-line flex items-center justify-between">
              <h2 className="text-lg font-semibold">Pending Invites</h2>
              <span className="text-xs text-muted">{invites.filter(i => !i.accepted).length} pending</span>
            </div>
            {invites.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <div className="w-12 h-12 bg-panelAlt rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg className="w-6 h-6 text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" /></svg>
                </div>
                <p className="text-sm text-subtle">No invites sent yet.</p>
              </div>
            ) : (
              <div className="divide-y divide-line">
                {invites.map((i) => (
                  <div key={i.id} className="px-6 py-4 flex items-center justify-between hover:bg-panelAlt/30 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-panelAlt flex items-center justify-center text-sm font-bold text-body">{i.email[0].toUpperCase()}</div>
                      <div>
                        <div className="text-sm font-medium text-heading">{i.email}</div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${i.role === 'admin' ? 'bg-brandLight/20 text-brandLight border border-brandLight/35' : 'bg-panelAlt text-subtle border border-line'}`}>{i.role}</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${i.accepted ? 'bg-brand/10 text-brand border border-brand/35' : 'bg-warn/20 text-warn border border-warn/35'}`}>{i.accepted ? 'Accepted' : 'Pending'}</span>
                          <span className="text-[10px] text-muted">Expires {new Date(i.expiresAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!i.accepted && (
                        <button onClick={() => copyLink(`/invite/${i.token}`)} className="px-3 py-1.5 rounded-lg bg-panelAlt hover:bg-panelAlt border border-line text-xs text-body transition-colors">
                          {copied === `/invite/${i.token}` ? 'Copied!' : 'Copy Link'}
                        </button>
                      )}
                      <button onClick={() => del(i.id)} className="px-3 py-1.5 rounded-lg bg-sev-critical/10 hover:bg-sev-critical/20 border border-sev-critical/35 text-xs text-sev-critical transition-colors">Revoke</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
