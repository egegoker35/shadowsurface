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

  if (!ready) return <div className="min-h-screen bg-ink" />;

  return (
    // The app shell stays dark; only the public pages use the light canvas.
    <div className="min-h-screen bg-ink text-cream">
      <Navbar variant="dark" />
      <div className="border-b border-cream/10">
        <nav
          aria-label="Workspace sections"
          className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4"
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
                    ? 'border-jade text-cream'
                    : 'border-transparent text-dim hover:border-cream/20 hover:text-cream'
                }`}
              >
                {s.label}
              </Link>
            );
          })}
        </nav>
      </div>
      <main className="mx-auto max-w-7xl px-4 pb-12 pt-8">{children}</main>
    </div>
  );
}
