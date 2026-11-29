'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clearSession } from '@/lib/session';

const LINKS = [
  { href: '/features', label: 'Features' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/blog', label: 'Blog' },
  { href: '/contact', label: 'Contact' },
];

const WORKSPACE = [
  { href: '/dashboard', label: 'Overview', hint: 'Start a scan' },
  { href: '/dashboard/scans', label: 'Scans', hint: 'History and reports' },
  { href: '/dashboard/domains', label: 'Domains', hint: 'Verified ownership' },
  { href: '/dashboard/scheduled-scans', label: 'Scheduled scans', hint: null },
  { href: '/dashboard/integrations', label: 'Integrations', hint: 'Webhooks and API keys' },
  { href: '/dashboard/team', label: 'Team', hint: 'Seats and invites' },
];

/**
 * Decodes the session token for display only. The signature is verified server-side on every
 * API call; here we only need the address to label the account control, and shipping a round
 * trip for that would make the header wait on the network.
 */
function emailFromToken(token: string | null): string | null {
  if (!token) return null;
  try {
    const segment = token.split('.')[1];
    if (!segment) return null;
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(segment.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    return typeof payload?.email === 'string' ? payload.email : null;
  } catch {
    return null;
  }
}

function initialsOf(email: string | null): string {
  if (!email) return 'SS';
  const local = email.split('@')[0] || '';
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return local.slice(0, 2).toUpperCase();
}

export default function Navbar() {
  const [token, setToken] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  const [account, setAccount] = useState<{ email: string | null; plan: string | null } | null>(null);
  // Decoded locally for an instant first paint, then confirmed against the server below.
  const decodedEmail = useMemo(() => emailFromToken(token), [token]);
  const email = account?.email || decodedEmail;
  const initials = useMemo(() => initialsOf(email), [email]);
  const handle = email ? email.split('@')[0] : null;

  useEffect(() => {
    setToken(localStorage.getItem('ss_token'));
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // The header used to trust the stored JWT without asking the server, so an expired token
  // still showed a signed-in account and every dashboard call answered 401 behind it.
  useEffect(() => {
    if (!token) { setAccount(null); return; }
    let cancelled = false;
    fetch('/api/session', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          clearSession();
          setToken(null);
          setAccount(null);
          return;
        }
        if (!res.ok) return;
        const d = await res.json();
        setAccount({ email: d.user?.email || null, plan: d.plan || null });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [token, pathname]);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const logout = () => {
    clearSession();
    setToken(null);
    setAccount(null);
    window.location.href = '/';
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-150 ${
        scrolled || mobileOpen
          ? 'border-b border-line bg-canvas/85 backdrop-blur-xl'
          : 'border-b border-transparent'
      }`}
    >
      <nav className="mx-auto flex h-14 max-w-[1140px] items-center justify-between gap-6 px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="ShadowSurface home">
          <span aria-hidden className="grid h-[15px] w-[15px] grid-cols-2 gap-[2.5px]">
            <span className="bg-heading" />
            <span className="bg-brand" />
            <span className="bg-brand/45" />
            <span className="bg-heading/70" />
          </span>
          <span className="text-[14px] font-semibold tracking-[-0.015em] text-heading">ShadowSurface</span>
        </Link>

        {/* The marketing links only exist for signed-out visitors. Keeping empty space for them
            while signed in pushed the account control into the far corner and made it read as a
            utility rather than the primary way back into the product. */}
        <div className="hidden flex-1 items-center justify-center gap-8 md:flex">
          {!token &&
            LINKS.map((l) => {
              const active = pathname === l.href || pathname?.startsWith(l.href + '/');
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`text-[13px] transition-colors ${
                    active ? 'text-heading' : 'text-muted hover:text-heading'
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
        </div>

        <div className="hidden shrink-0 items-center gap-2.5 md:flex">
          {token ? (
            <>
              {!pathname?.startsWith('/dashboard') && (
                <Link
                  href="/dashboard"
                  className="rounded-md border border-line px-3 py-1.5 text-[12.5px] font-medium text-body transition-colors hover:border-lineStrong hover:text-heading"
                >
                  Dashboard
                </Link>
              )}

              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  aria-label={email ? `Account menu for ${email}` : 'Account menu'}
                  className={`group flex items-center gap-2.5 rounded-lg border py-1 pl-1 pr-3 transition-colors ${
                    menuOpen
                      ? 'border-brand/70 bg-brand/[0.12]'
                      : 'border-brand/35 bg-brand/[0.07] hover:border-brand/60 hover:bg-brand/[0.12]'
                  }`}
                >
                  <span
                    aria-hidden
                    className="flex h-8 w-8 items-center justify-center rounded-md bg-brand text-[12px] font-bold tracking-[0.01em] text-[#04140C]"
                  >
                    {initials}
                  </span>
                  <span className="flex min-w-0 flex-col items-start leading-none">
                    <span className="max-w-[172px] truncate text-[13px] font-semibold text-heading">
                      {handle || 'Account'}
                    </span>
                    <span className="mt-1 flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.08em] text-brandLight">
                      <span aria-hidden className="h-1 w-1 rounded-full bg-brand" />
                      Account
                    </span>
                  </span>
                  <svg
                    aria-hidden
                    className={`h-3 w-3 shrink-0 text-muted transition-transform ${menuOpen ? 'rotate-180' : ''}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-[292px] overflow-hidden rounded-xl border border-line bg-panel shadow-pop"
                  >
                    {/* identity first: the menu used to open on a list of links with no indication
                        of which account it belonged to */}
                    <div className="flex items-center gap-3 border-b border-line bg-panelAlt px-4 py-3.5">
                      <span
                        aria-hidden
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand text-[12.5px] font-bold text-[#04140C]"
                      >
                        {initials}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-medium text-heading">{email || 'Signed in'}</p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-[0.07em] text-brandLight">
                          <span aria-hidden className="h-1 w-1 rounded-full bg-brand" />
                          Signed in
                          {account?.plan && (
                            <span className="rounded border border-line bg-canvas px-1 py-px text-[9.5px] tracking-[0.06em] text-muted">
                              {account.plan}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <p className="px-4 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-subtle">
                      Workspace
                    </p>
                    <div className="pb-1.5">
                      {WORKSPACE.map((m) => {
                        const active = m.href === '/dashboard' ? pathname === m.href : pathname?.startsWith(m.href);
                        return (
                          <Link
                            key={m.href}
                            href={m.href}
                            role="menuitem"
                            onClick={() => setMenuOpen(false)}
                            aria-current={active ? 'page' : undefined}
                            className={`block px-4 py-2 text-[13px] transition-colors hover:bg-panelAlt hover:text-heading ${
                              active ? 'text-brandLight' : 'text-body'
                            }`}
                          >
                            {m.label}
                          </Link>
                        );
                      })}
                    </div>

                    <div className="border-t border-line p-2">
                      <Link
                        href="/dashboard/settings"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center justify-between gap-2 rounded-lg border border-brand/25 bg-brand/[0.08] px-3 py-2 text-[12.5px] font-medium text-brandLight transition-colors hover:border-brand/50 hover:bg-brand/12"
                      >
                        Account settings
                        <span aria-hidden className="text-[13px] leading-none">
                          →
                        </span>
                      </Link>
                    </div>

                    <div className="border-t border-line px-2 py-1.5">
                      <Link
                        href="/privacy"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="block rounded-md px-2 py-1.5 text-[12px] text-muted transition-colors hover:text-heading"
                      >
                        Privacy policy
                      </Link>
                      <Link
                        href="/terms"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="block rounded-md px-2 py-1.5 text-[12px] text-muted transition-colors hover:text-heading"
                      >
                        Terms of service
                      </Link>
                    </div>

                    <div className="border-t border-line p-2">
                      <button
                        onClick={() => {
                          setMenuOpen(false);
                          logout();
                        }}
                        role="menuitem"
                        className="w-full rounded-md px-3 py-2 text-left text-[12.5px] font-medium text-danger transition-colors hover:bg-danger/10"
                      >
                        Log out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-md px-3 py-1.5 text-[13px] text-muted transition-colors hover:text-heading"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-md bg-brand px-3.5 py-2 text-[13px] font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6]"
              >
                Start scanning
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          {/* On phones the account had no presence in the bar at all. The initials chip keeps the
              signed-in identity one tap away instead of hiding it behind the burger icon. */}
          {token && (
            <button
              onClick={() => setMobileOpen(true)}
              aria-label={email ? `Open account menu for ${email}` : 'Open account menu'}
              className="flex h-8 w-8 items-center justify-center rounded-md bg-brand text-[11px] font-bold tracking-[0.01em] text-[#04140C]"
            >
              {initials}
            </button>
          )}
          <button
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="flex h-9 w-9 items-center justify-center text-heading"
          >
            <span className="relative block h-3 w-5">
              <span
                className={`absolute left-0 h-px w-5 bg-heading transition-transform ${
                  mobileOpen ? 'top-1.5 rotate-45' : 'top-0'
                }`}
              />
              <span
                className={`absolute left-0 h-px w-5 bg-heading transition-opacity ${
                  mobileOpen ? 'top-1.5 opacity-0' : 'top-1.5'
                }`}
              />
              <span
                className={`absolute left-0 h-px w-5 bg-heading transition-transform ${
                  mobileOpen ? 'top-1.5 -rotate-45' : 'top-3'
                }`}
              />
            </span>
          </button>
        </div>
      </nav>

      {mobileOpen && (
        <div className="h-[calc(100dvh-3.5rem)] overflow-y-auto overscroll-contain border-t border-line bg-canvas px-6 pb-10 pt-3 md:hidden">
          {token ? (
            <>
              {/* Same identity block as the desktop menu, so the phone layout answers "which
                  account am I in?" before it lists any navigation. */}
              <div className="rounded-xl border border-brand/30 bg-brand/[0.07] p-3.5">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand text-[13px] font-bold text-[#04140C]"
                  >
                    {initials}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-medium text-heading">{email || 'Signed in'}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-[0.07em] text-brandLight">
                      <span aria-hidden className="h-1 w-1 rounded-full bg-brand" />
                      Signed in
                      {account?.plan && (
                        <span className="rounded border border-line bg-canvas px-1 py-px text-[9.5px] tracking-[0.06em] text-muted">
                          {account.plan}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="mt-3.5 grid grid-cols-2 gap-2">
                  <Link
                    href="/dashboard"
                    className="rounded-md bg-brand py-2.5 text-center text-[13px] font-semibold text-[#04140C]"
                  >
                    Dashboard
                  </Link>
                  <Link
                    href="/dashboard/settings"
                    className="rounded-md border border-lineStrong py-2.5 text-center text-[13px] font-medium text-heading"
                  >
                    Settings
                  </Link>
                </div>
              </div>

              <p className="px-0.5 pb-1 pt-5 text-[10px] font-semibold uppercase tracking-[0.1em] text-subtle">
                Workspace
              </p>
              {WORKSPACE.map((m) => {
                const active = m.href === '/dashboard' ? pathname === m.href : pathname?.startsWith(m.href);
                return (
                  <Link
                    key={m.href}
                    href={m.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-baseline justify-between gap-3 border-b border-line py-3 text-[14px] ${
                      active ? 'text-brandLight' : 'text-body'
                    }`}
                  >
                    <span>{m.label}</span>
                    {m.hint && <span className="text-[11px] text-subtle">{m.hint}</span>}
                  </Link>
                );
              })}

              <button
                onClick={logout}
                className="mt-5 w-full rounded-md border border-danger/35 py-2.5 text-[14px] font-medium text-danger"
              >
                Log out
              </button>
            </>
          ) : (
            <>
              {LINKS.map((l) => (
                <Link key={l.href} href={l.href} className="block border-b border-line py-3 text-[15px] text-heading">
                  {l.label}
                </Link>
              ))}
              <div className="mt-4 flex gap-2">
                <Link
                  href="/login"
                  className="flex-1 rounded-md border border-lineStrong py-2.5 text-center text-[14px] text-heading"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="flex-1 rounded-md bg-brand py-2.5 text-center text-[14px] font-semibold text-[#04140C]"
                >
                  Start scanning
                </Link>
              </div>
            </>
          )}
        </div>
      )}
    </header>
  );
}
