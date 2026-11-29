'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [nextPath, setNextPath] = useState('/dashboard');
  const [loading, setLoading] = useState(false);

  // A rejected token used to leave the dashboard rendering empty data with no explanation.
  // The session-aware fetches now send the visitor here; this tells them why.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('expired')) setNotice('Your session ended. Sign in again to continue.');
    else if (params.get('auth')) setNotice('Sign in to open that page.');
    const next = params.get('next');
    // A leading '/' alone is not enough: '//evil.example' and '/\evil.example' are
    // protocol-relative URLs, so the browser would leave the site right after a real login.
    const isLocalPath = !!next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\');
    if (isLocalPath) setNextPath(next!);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError('');
    try {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      let data: any = {};
      try { data = await res.json(); } catch { data = { error: `Server returned ${res.status}. Please try again.` }; }
      if (!res.ok) setError(data.error || `Login failed (${res.status})`);
      else { localStorage.setItem('ss_token', data.token); window.location.href = nextPath; }
    } catch { setError('Network error. Server may be down.'); }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-canvas text-body">
      <Navbar />
      <div className="flex justify-center px-4 pb-20 pt-24 sm:pt-28">
        <div className="w-full max-w-[400px]">
          <div className="relative overflow-hidden border border-line bg-panel p-8">
            <span aria-hidden className="absolute inset-x-0 top-0 h-[2px] bg-brand" />
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-subtle">
              <span className="h-1.5 w-1.5 bg-brand" />
              <span>Account</span>
            </div>
            <h1 className="mt-3 text-[1.9rem]  leading-tight tracking-[-0.03em]  font-semibold">
              Sign in
            </h1>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              Access the workspaces you own. Scans run only against domains verified on your account.
            </p>

            {notice && !error && (
              <div role="status" className="mt-5 border border-warn/30 bg-warn/10 px-3 py-2 text-[12.5px] text-warn">
                {notice}
              </div>
            )}
            {error && (
              <div className="mt-5 border border-danger/25 bg-dangerSoft px-3 py-2 text-[12.5px] text-danger">{error}</div>
            )}

            <form onSubmit={submit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="email" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">Email</label>
                <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="w-full border border-lineStrong bg-canvas px-3 py-2.5 text-sm text-heading placeholder:text-subtle focus:border-brand/60 focus:outline-none" />
              </div>
              <div>
                <label htmlFor="password" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">Password</label>
                <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="w-full border border-lineStrong bg-canvas px-3 py-2.5 text-sm text-heading placeholder:text-subtle focus:border-brand/60 focus:outline-none" />
              </div>
              <button type="submit" disabled={loading} className="w-full bg-brand py-2.5 text-sm font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6] disabled:opacity-50">
                {loading ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <div className="mt-6 flex items-center justify-between border-t border-line pt-4 text-[12.5px]">
              <Link href="/forgot-password" className="text-muted transition-colors hover:text-brandLight">
                Forgot password?
              </Link>
              <span className="text-subtle">
                No account?{' '}
                <Link href="/register" className="text-brandLight transition-colors hover:text-brandLight">
                  Create one
                </Link>
              </span>
            </div>
          </div>
          <p className="mt-4 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-subtle">
            External surface only · no agent installed
          </p>
        </div>
      </div>
    </div>
  );
}
