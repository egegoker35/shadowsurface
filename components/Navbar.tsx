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
 * One header for the whole site. Marketing and the workspace share it: a 56px bar, one hairline,
 * no raised chrome until the page scrolls.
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
    const handleScroll = () => setScrolled(window.scrollY > 4);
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
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-150 ${
        scrolled || mobileOpen
          ? 'border-b border-line bg-canvas/80 backdrop-blur-xl'
          : 'border-b border-transparent'
      }`}
    >
      <nav className="mx-auto flex h-14 max-w-[1140px] items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2.5" aria-label="ShadowSurface home">
          <span aria-hidden className="grid h-[15px] w-[15px] grid-cols-2 gap-[2.5px]">
            <span className="bg-heading" />
            <span className="bg-brand" />
            <span className="bg-brand/45" />
            <span className="bg-heading/70" />
          </span>
          <span className="text-[14px] font-semibold tracking-[-0.015em] text-heading">ShadowSurface</span>
        </Link>

        {/* Inside the workspace the marketing sections are noise: the product nav is the
            Dashboard/Account pair on the right, so the top-level links only appear signed out. */}
        <div className={`hidden items-center gap-8 md:flex ${token ? 'md:invisible' : ''}`}>
          {LINKS.map((l) => {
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

        <div className="hidden items-center gap-2 md:flex">
          {token ? (
            <>
              <Link
                href="/dashboard"
                className="rounded-md px-3 py-1.5 text-[13px] text-muted transition-colors hover:text-heading"
              >
                Dashboard
              </Link>
              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2 rounded-md border border-line px-2.5 py-1.5 text-[13px] text-body transition-colors hover:border-lineStrong hover:text-heading"
                >
                  <span className="flex h-4.5 w-4.5 h-[18px] w-[18px] items-center justify-center rounded-md bg-panelAlt text-[10px] font-semibold text-heading">
                    P
                  </span>
                  <span>Account</span>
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
                    className="absolute right-0 mt-2 w-56 overflow-hidden rounded-lg border border-line bg-panel py-1 shadow-pop"
                  >
                    {MENU.map((m) => (
                      <Link
                        key={m.href}
                        href={m.href}
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="block px-3.5 py-2 text-[13px] text-body transition-colors hover:bg-panelAlt hover:text-heading"
                      >
                        {m.label}
                      </Link>
                    ))}
                    <div className="my-1 border-t border-line" />
                    <Link
                      href="/privacy"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="block px-3.5 py-2 text-[13px] text-muted transition-colors hover:bg-panelAlt hover:text-heading"
                    >
                      Privacy policy
                    </Link>
                    <Link
                      href="/terms"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="block px-3.5 py-2 text-[13px] text-muted transition-colors hover:bg-panelAlt hover:text-heading"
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
                      className="w-full px-3.5 py-2 text-left text-[13px] text-danger transition-colors hover:bg-panelAlt"
                    >
                      Log out
                    </button>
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
                className="rounded-md bg-brand px-3.5 py-2 text-[13px] font-medium text-[#04140C] transition-colors hover:bg-[#3EE0A6]"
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
        <div className="h-[calc(100dvh-3.5rem)] overflow-y-auto overscroll-contain border-t border-line bg-canvas px-6 pb-10 pt-2 md:hidden">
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
                className="mt-4 w-full rounded-md border border-lineStrong py-2.5 text-[14px] text-heading"
              >
                Log out
              </button>
            </>
          ) : (
            <div className="mt-4 flex gap-2">
              <Link
                href="/login"
                className="flex-1 rounded-md border border-lineStrong py-2.5 text-center text-[14px] text-heading"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="flex-1 rounded-md bg-brand py-2.5 text-center text-[14px] font-medium text-[#04140C]"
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
