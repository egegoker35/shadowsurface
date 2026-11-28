'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, useRef } from 'react';

const LINKS = [
  { href: '/features', label: 'Features' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/blog', label: 'Blog' },
  { href: '/contact', label: 'Contact' },
];

const MENU = [
  { href: '/dashboard/settings', label: 'Settings' },
  { href: '/dashboard/scheduled-scans', label: 'Scheduled scans' },
  { href: '/dashboard/integrations', label: 'Integrations' },
  { href: '/dashboard/domains', label: 'Domains' },
  { href: '/dashboard/team', label: 'Team' },
];

/**
 * `variant="dark"` is used inside the authenticated app, where the surrounding shell is dark.
 * Public pages default to the light paper surface.
 */
export default function Navbar({ variant = 'light' }: { variant?: 'light' | 'dark' }) {
  const dark = variant === 'dark';
  const [token, setToken] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    setToken(localStorage.getItem('ss_token'));
    const handleScroll = () => setScrolled(window.scrollY > 8);
    handleScroll();
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const logout = () => { localStorage.removeItem('ss_token'); window.location.href = '/'; };

  const shell = dark
    ? scrolled || mobileOpen
      ? 'border-b border-cream/10 bg-ink/90 backdrop-blur-md'
      : 'border-b border-transparent'
    : scrolled || mobileOpen
      ? 'border-b border-line bg-canvas/85 backdrop-blur-md'
      : 'border-b border-transparent';

  const wordmark = dark ? 'text-cream' : 'text-heading';
  const wordmarkTail = dark ? 'text-cream/55' : 'text-subtle';
  const linkBase = dark ? 'text-dim hover:text-cream' : 'text-body hover:text-heading';
  const linkActive = dark ? 'text-jadeLight' : 'text-brand';
  const markMain = dark ? 'bg-jade' : 'bg-brand';
  const markSoft = dark ? 'bg-jade/30' : 'bg-brand/25';

  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-colors duration-200 ${shell}`}>
      <nav className="mx-auto flex h-16 max-w-[1120px] items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2.5" aria-label="ShadowSurface home">
          <span aria-hidden className="grid h-[15px] w-[15px] grid-cols-2 gap-[3px]">
            <span className={markMain} />
            <span className={markSoft} />
            <span className={markSoft} />
            <span className={markMain} />
          </span>
          <span className={`text-[14.5px] font-semibold tracking-[-0.01em] ${wordmark}`}>
            Shadow<span className={wordmarkTail}>Surface</span>
          </span>
        </Link>

        <div className="hidden items-center gap-7 md:flex">
          {LINKS.map((l) => {
            const active = pathname === l.href || pathname?.startsWith(l.href + '/');
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`text-[13.5px] transition-colors ${active ? linkActive : linkBase}`}
              >
                {l.label}
              </Link>
            );
          })}
        </div>

        <div className="hidden items-center gap-5 md:flex">
          {token ? (
            <>
              <Link
                href="/dashboard"
                className={`text-[13.5px] transition-colors ${linkBase}`}
              >
                Dashboard
              </Link>
              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  className={
                    dark
                      ? 'flex items-center gap-2 rounded-[3px] border border-cream/15 px-3 py-1.5 text-[13px] text-cream transition-colors hover:border-cream/30'
                      : 'flex items-center gap-2 rounded-[3px] border border-lineStrong px-3 py-1.5 text-[13px] text-body transition-colors hover:border-heading/40'
                  }
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                      dark ? 'bg-jade text-ink' : 'bg-brand text-white'
                    }`}
                  >
                    P
                  </span>
                  <span>Profile</span>
                  <svg
                    className={`h-3 w-3 transition-transform ${menuOpen ? 'rotate-180' : ''} ${dark ? 'text-faint' : 'text-subtle'}`}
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
                    className={`absolute right-0 mt-2 w-52 overflow-hidden rounded-[3px] border shadow-xl ${
                      dark
                        ? 'border-cream/15 bg-ink2 shadow-black/60'
                        : 'border-line bg-panel shadow-heading/10'
                    }`}
                  >
                    {MENU.map((m) => (
                      <Link
                        key={m.href}
                        href={m.href}
                        onClick={() => setMenuOpen(false)}
                        className={`block px-4 py-2.5 text-[13px] transition-colors ${
                          dark
                            ? 'text-dim hover:bg-jade/10 hover:text-cream'
                            : 'text-body hover:bg-panelAlt hover:text-heading'
                        }`}
                      >
                        {m.label}
                      </Link>
                    ))}
                    <div className={dark ? 'border-t border-cream/10' : 'border-t border-line'} />
                    <Link
                      href="/privacy"
                      onClick={() => setMenuOpen(false)}
                      className={`block px-4 py-2.5 text-[13px] transition-colors ${
                        dark ? 'text-dim hover:bg-jade/10 hover:text-cream' : 'text-body hover:bg-panelAlt hover:text-heading'
                      }`}
                    >
                      Privacy policy
                    </Link>
                    <Link
                      href="/terms"
                      onClick={() => setMenuOpen(false)}
                      className={`block px-4 py-2.5 text-[13px] transition-colors ${
                        dark ? 'text-dim hover:bg-jade/10 hover:text-cream' : 'text-body hover:bg-panelAlt hover:text-heading'
                      }`}
                    >
                      Terms of service
                    </Link>
                    <div className={dark ? 'border-t border-cream/10' : 'border-t border-line'} />
                    <button
                      onClick={() => { setMenuOpen(false); logout(); }}
                      className={`w-full px-4 py-2.5 text-left text-[13px] transition-colors ${
                        dark ? 'text-[#C9726A] hover:bg-cream/5' : 'text-danger hover:bg-panelAlt'
                      }`}
                    >
                      Logout
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link href="/login" className={`text-[13.5px] transition-colors ${linkBase}`}>
                Sign in
              </Link>
              <Link
                href="/register"
                className={
                  dark
                    ? 'rounded-[3px] bg-jade px-4 py-2 text-[13px] font-semibold text-ink transition-colors hover:bg-[#6FC7A5]'
                    : 'rounded-[3px] bg-brand px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-brandLight'
                }
              >
                Start scanning
              </Link>
            </>
          )}
        </div>

        <button
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
          className={`flex h-9 w-9 items-center justify-center md:hidden ${dark ? 'text-cream' : 'text-heading'}`}
        >
          <span className="relative block h-3 w-5">
            <span
              className={`absolute left-0 h-px w-5 transition-transform ${dark ? 'bg-cream' : 'bg-heading'} ${
                mobileOpen ? 'top-1.5 rotate-45' : 'top-0'
              }`}
            />
            <span
              className={`absolute left-0 h-px w-5 transition-opacity ${dark ? 'bg-cream' : 'bg-heading'} ${
                mobileOpen ? 'top-1.5 opacity-0' : 'top-1.5'
              }`}
            />
            <span
              className={`absolute left-0 h-px w-5 transition-transform ${dark ? 'bg-cream' : 'bg-heading'} ${
                mobileOpen ? 'top-1.5 -rotate-45' : 'top-3'
              }`}
            />
          </span>
        </button>
      </nav>

      {mobileOpen && (
        <div
          className={`px-6 pb-6 pt-2 md:hidden ${
            dark ? 'border-t border-cream/10 bg-ink' : 'border-t border-line bg-canvas'
          }`}
        >
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`block border-b py-3 text-[15px] ${
                dark ? 'border-cream/10 text-cream' : 'border-line text-heading'
              }`}
            >
              {l.label}
            </Link>
          ))}
          {token ? (
            <>
              <Link
                href="/dashboard"
                className={`block border-b py-3 text-[15px] ${dark ? 'border-cream/10 text-cream' : 'border-line text-heading'}`}
              >
                Dashboard
              </Link>
              {MENU.map((m) => (
                <Link
                  key={m.href}
                  href={m.href}
                  className={`block border-b py-3 text-[14px] ${dark ? 'border-cream/10 text-dim' : 'border-line text-body'}`}
                >
                  {m.label}
                </Link>
              ))}
              <button
                onClick={logout}
                className={`mt-4 w-full rounded-[3px] border py-2.5 text-[14px] ${
                  dark ? 'border-cream/20 text-cream' : 'border-lineStrong text-heading'
                }`}
              >
                Logout
              </button>
            </>
          ) : (
            <div className="mt-4 flex gap-3">
              <Link
                href="/login"
                className={`flex-1 rounded-[3px] border py-2.5 text-center text-[14px] ${
                  dark ? 'border-cream/20 text-cream' : 'border-lineStrong text-heading'
                }`}
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className={`flex-1 rounded-[3px] py-2.5 text-center text-[14px] font-semibold ${
                  dark ? 'bg-jade text-ink' : 'bg-brand text-white'
                }`}
              >
                Start scanning
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
