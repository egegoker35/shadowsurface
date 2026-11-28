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
  { href: '/dashboard', label: 'Overview' },
  { href: '/dashboard/domains', label: 'Domains' },
  { href: '/dashboard/scans', label: 'Scans' },
  { href: '/dashboard/scheduled-scans', label: 'Scheduled scans' },
  { href: '/dashboard/integrations', label: 'Integrations' },
  { href: '/dashboard/team', label: 'Team' },
  { href: '/dashboard/settings', label: 'Settings' },
];

/**
 * One header for the whole site. The marketing pages and the workspace used to render two
 * different colour schemes from the same component; now that every surface is dark, the
 * `variant` prop is gone and there is a single treatment to keep correct.
 */
export default function Navbar() {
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
    window.addEventListener('scroll', handleScroll, { passive: true });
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

  const logout = () => {
    localStorage.removeItem('ss_token');
    window.location.href = '/';
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-200 ${
        scrolled || mobileOpen
          ? 'border-b border-line bg-canvas/85 backdrop-blur-md'
          : 'border-b border-transparent'
      }`}
    >
      <nav className="mx-auto flex h-16 max-w-[1120px] items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2.5" aria-label="ShadowSurface home">
          <span aria-hidden className="grid h-[15px] w-[15px] grid-cols-2 gap-[3px]">
            <span className="bg-brand" />
            <span className="bg-brand/30" />
            <span className="bg-brand/30" />
            <span className="bg-brand" />
          </span>
          <span className="text-[14.5px] font-semibold tracking-[-0.01em] text-heading">
            Shadow<span className="text-subtle">Surface</span>
          </span>
        </Link>

        <div className="hidden items-center gap-7 md:flex">
          {LINKS.map((l) => {
            const active = pathname === l.href || pathname?.startsWith(l.href + '/');
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`text-[13.5px] transition-colors ${
                  active ? 'text-brandLight' : 'text-body hover:text-heading'
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </div>

        <div className="hidden items-center gap-5 md:flex">
          {token ? (
            <>
              <Link href="/dashboard" className="text-[13.5px] text-body transition-colors hover:text-heading">
                Dashboard
              </Link>
              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2 rounded-[4px] border border-lineStrong px-3 py-1.5 text-[13px] text-body transition-colors hover:border-brandLight/50 hover:text-heading"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-white">
                    P
                  </span>
                  <span>Profile</span>
                  <svg
                    className={`h-3 w-3 text-subtle transition-transform ${menuOpen ? 'rotate-180' : ''}`}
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
                    className="absolute right-0 mt-2 w-56 overflow-hidden rounded-[4px] border border-lineStrong bg-panel py-1 shadow-[0_18px_50px_-12px_rgba(0,0,0,0.75)]"
                  >
                    {MENU.map((m) => (
                      <Link
                        key={m.href}
                        href={m.href}
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="block px-4 py-2 text-[13px] text-body transition-colors hover:bg-panelAlt hover:text-heading"
                      >
                        {m.label}
                      </Link>
                    ))}
                    <div className="my-1 border-t border-line" />
                    <Link
                      href="/privacy"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="block px-4 py-2 text-[13px] text-muted transition-colors hover:bg-panelAlt hover:text-heading"
                    >
                      Privacy policy
                    </Link>
                    <Link
                      href="/terms"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="block px-4 py-2 text-[13px] text-muted transition-colors hover:bg-panelAlt hover:text-heading"
                    >
                      Terms of service
                    </Link>
                    <div className="my-1 border-t border-line" />
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        logout();
                      }}
                      role="menuitem"
                      className="w-full px-4 py-2 text-left text-[13px] text-danger transition-colors hover:bg-panelAlt"
                    >
                      Log out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link href="/login" className="text-[13.5px] text-body transition-colors hover:text-heading">
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-[4px] bg-brand px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:brightness-110 hover:text-white"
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
          className="flex h-9 w-9 items-center justify-center text-heading md:hidden"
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
      </nav>

      {mobileOpen && (
        <div className="border-t border-line bg-canvas px-6 pb-6 pt-2 md:hidden">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="block border-b border-line py-3 text-[15px] text-heading">
              {l.label}
            </Link>
          ))}
          {token ? (
            <>
              {MENU.map((m) => (
                <Link key={m.href} href={m.href} className="block border-b border-line py-3 text-[14px] text-body last:border-b-0">
                  {m.label}
                </Link>
              ))}
              <button
                onClick={logout}
                className="mt-4 w-full rounded-[4px] border border-lineStrong py-2.5 text-[14px] text-heading"
              >
                Log out
              </button>
            </>
          ) : (
            <div className="mt-4 flex gap-3">
              <Link
                href="/login"
                className="flex-1 rounded-[4px] border border-lineStrong py-2.5 text-center text-[14px] text-heading"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="flex-1 rounded-[4px] bg-brand py-2.5 text-center text-[14px] font-semibold text-white"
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
