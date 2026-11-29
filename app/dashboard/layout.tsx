'use client';
import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import Navbar from '@/components/Navbar';

// Every section of the workspace gets a visible entry point. Previously these routes existed
// but were reachable only from inside the profile dropdown, so most of the product was hidden.
const SECTIONS = [
  { href: '/dashboard', label: 'Overview' },
  { href: '/dashboard/domains', label: 'Domains' },
  { href: '/dashboard/scans', label: 'Scans' },
  { href: '/dashboard/scheduled-scans', label: 'Scheduled' },
  { href: '/dashboard/integrations', label: 'Integrations' },
  { href: '/dashboard/team', label: 'Team' },
  { href: '/dashboard/settings', label: 'Settings' },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('ss_token');
    if (!token) router.replace('/login');
    else setReady(true);
  }, [router]);

  // A scan report is a document, not a workspace screen: drop the section strip and the page
  // padding so the report can use the full width and print on its own.
  const isDocument = !!pathname && /\/scans\/[^/]+\/(report|changes)$/.test(pathname);

  if (!ready) return <div className="min-h-screen bg-canvas" />;

  return (
    <div className="min-h-screen bg-canvas pt-16 text-body print:pt-0">
      <Navbar />
      {!isDocument && (
      <div className="border-b border-line">
        <nav
          aria-label="Workspace sections"
          className="no-scrollbar mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4"
        >
          {SECTIONS.map((s) => {
            const active = s.href === '/dashboard' ? pathname === s.href : pathname?.startsWith(s.href);
            return (
              <Link
                key={s.href}
                href={s.href}
                aria-current={active ? 'page' : undefined}
                className={`whitespace-nowrap border-b-2 px-3 py-3 text-[13px] transition-colors ${
                  active
                    ? 'border-brand text-heading'
                    : 'border-transparent text-muted hover:border-lineStrong hover:text-heading'
                }`}
              >
                {s.label}
              </Link>
            );
          })}
        </nav>
      </div>
      )}
      <main className={isDocument ? 'print:p-0' : 'mx-auto max-w-7xl px-4 pb-12 pt-8'}>{children}</main>
    </div>
  );
}
