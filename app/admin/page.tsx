'use client';
import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import Sidebar from '@/components/admin/Sidebar';
import DashboardStats from '@/components/admin/DashboardStats';
import UsersTable from '@/components/admin/UsersTable';
import ScansTable from '@/components/admin/ScansTable';
import LeadsTable from '@/components/admin/LeadsTable';
import PaymentsTable from '@/components/admin/PaymentsTable';
import RevenuePanel from '@/components/admin/RevenuePanel';

const TAB_META: Record<string, { title: string; subtitle: string }> = {
  dashboard: { title: 'Dashboard', subtitle: 'Platform overview from live counts' },
  scans: { title: 'Scans', subtitle: 'Every scan, searchable and paginated' },
  users: { title: 'Users', subtitle: 'Accounts, roles, plans and billing period' },
  leads: { title: 'Leads', subtitle: 'Pricing enquiries awaiting review' },
  payments: { title: 'Payments', subtitle: 'On-chain USDT transfers, linked to TronScan' },
  revenue: { title: 'Revenue', subtitle: 'Monthly and per-plan totals' },
};

const SEARCHABLE = new Set(['users', 'scans', 'leads', 'payments']);

const TABS: [string, string][] = [
  ['dashboard', 'Dashboard'],
  ['scans', 'Scans'],
  ['users', 'Users'],
  ['leads', 'Leads'],
  ['payments', 'Payments'],
  ['revenue', 'Revenue'],
];

function LoadingCard() {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel" aria-hidden="true">
      <div className="border-b border-line px-6 py-4">
        <div className="h-3 w-32 animate-pulse rounded bg-panelAlt" />
      </div>
      <div className="space-y-3 p-6">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="h-4 animate-pulse rounded bg-panelAlt/70" style={{ width: `${92 - i * 7}%` }} />
        ))}
      </div>
    </div>
  );
}

export default function AdminPage() {
  const [token, setToken] = useState<string | null>(null);
  const [tab, setTab] = useState('dashboard');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [payload, setPayload] = useState<{ tab: string; data: any } | null>(null);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  // Only the active tab's response is rendered, so switching sections never flashes the
  // previous table while the next request is in flight.
  const data = payload?.tab === tab ? payload.data : null;

  useEffect(() => {
    const t = localStorage.getItem('ss_admin_token');
    if (!t) {
      window.location.replace('/admin-login');
      return;
    }
    setToken(t);
  }, []);

  // Typing should not fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  // A new tab starts from a clean filter state.
  useEffect(() => {
    setPage(1);
    setStatus('');
    setSearch('');
    setQuery('');
  }, [tab]);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const section = tab === 'dashboard' ? 'overview' : tab;
      const params = new URLSearchParams({ section, page: String(page) });
      if (query) params.set('q', query);
      if (status) params.set('status', status);
      const res = await fetch(`/api/admin?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` } });
      const d = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        setError(d.reason || d.error || 'This session is not authorized for the admin API.');
        return;
      }
      if (!res.ok) throw new Error(d.error || `API returned ${res.status}`);
      setPayload({ tab, data: d });
      setUpdatedAt(new Date());
      if (section === 'overview' && d.totals) setCounts(d.totals);
    } catch (e: any) {
      setError(e?.message || 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [token, tab, page, query, status]);

  const loadCounts = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/admin?section=overview&page=1', { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return;
      const d = await res.json().catch(() => ({}));
      if (d?.totals) setCounts(d.totals);
    } catch {
      // Counters are decoration; a failed refresh must not surface as an error.
    }
  }, [token]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (tab !== 'dashboard') loadCounts();
  }, [tab, loadCounts]);

  // Child tables refresh through here so the sidebar counters follow mutations.
  const refresh = useCallback(async () => {
    await fetchData();
    if (tab !== 'dashboard') loadCounts();
  }, [fetchData, loadCounts, tab]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const typing =
        !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
      if (event.key === '/' && !typing && SEARCHABLE.has(tab)) {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === 'Escape' && el === searchRef.current) {
        setSearch('');
        searchRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab]);

  const logout = () => {
    localStorage.removeItem('ss_admin_token');
    window.location.replace('/admin-login');
  };

  const meta = useMemo(() => TAB_META[tab] || TAB_META.dashboard, [tab]);

  if (!token) {
    return <div className="flex min-h-screen items-center justify-center bg-canvas text-subtle">Loading…</div>;
  }

  return (
    <div className="flex min-h-screen bg-canvas text-heading">
      <div className="hidden shrink-0 md:block">
        <Sidebar active={tab} onChange={setTab} counts={counts} />
      </div>
      <main className="min-w-0 flex-1 overflow-auto">
        {/* On a phone the fixed sidebar squeezed the content to ~130px, so the sections move to a
            sticky horizontal strip and the table gets the full width. */}
        <div className="no-scrollbar sticky top-0 z-30 flex gap-1 overflow-x-auto border-b border-line bg-canvas px-3 py-2 md:hidden">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === id ? 'bg-brand/15 text-brandLight' : 'text-subtle hover:bg-brand/5'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="mb-1.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                <span>Admin</span>
                <span className="text-lineStrong">/</span>
                <span className="text-brandLight">{meta.title}</span>
              </div>
              <h1 className="text-[26px] font-semibold tracking-tight">{meta.title}</h1>
              <p className="mt-1 text-sm text-muted">{meta.subtitle}</p>
            </div>
            <div className="flex items-center gap-2.5">
              {updatedAt && !loading && (
                <span className="hidden text-[11px] tabular-nums text-muted sm:block">
                  Updated{' '}
                  {updatedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              )}
              <button
                onClick={fetchData}
                disabled={loading}
                className="rounded-lg border border-line bg-panelAlt/80 px-3.5 py-2 text-[13px] font-semibold text-heading transition-colors hover:border-lineStrong disabled:opacity-50"
              >
                {loading ? 'Refreshing…' : 'Refresh'}
              </button>
              <button
                onClick={logout}
                className="rounded-lg border border-sev-critical/35 bg-sev-critical/10 px-3.5 py-2 text-[13px] font-semibold text-sev-critical transition-colors hover:bg-sev-critical/20"
              >
                Logout
              </button>
            </div>
          </div>

          {/* Errors stay inside the console: the operator keeps the section strip, the
              search box and their session instead of losing the page to a status code. */}
          {error && (
            <div
              role="alert"
              className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-sev-critical/35 bg-sev-critical/10 px-4 py-3"
            >
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-sev-critical">This view did not load</div>
                <div className="mt-0.5 break-words text-xs text-sev-critical/85">{error}</div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <button
                  onClick={fetchData}
                  disabled={loading}
                  className="rounded-lg border border-sev-critical/40 px-3 py-1.5 text-[11px] font-bold text-sev-critical transition-colors hover:bg-sev-critical/15 disabled:opacity-50"
                >
                  Retry
                </button>
                <button
                  onClick={logout}
                  className="rounded-lg border border-line px-3 py-1.5 text-[11px] font-bold text-body transition-colors hover:text-heading"
                >
                  Sign out
                </button>
              </div>
            </div>
          )}

          {SEARCHABLE.has(tab) && (
            <div className="mb-5 flex flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-80">
                <input
                  ref={searchRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tab === 'scans' ? 'Search target…' : tab === 'payments' ? 'Search email or tx hash…' : 'Search…'}
                  aria-label="Search this table"
                  className="w-full rounded-lg border border-line bg-panel px-3.5 py-2.5 pr-9 text-sm text-heading placeholder:text-body focus:border-brand/40 focus:outline-none"
                />
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-muted">
                  /
                </kbd>
              </div>
              {tab === 'scans' && (
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by scan status"
                  className="rounded-lg border border-line bg-panel px-3 py-2.5 text-sm text-body focus:border-brand/40 focus:outline-none"
                >
                  <option value="">All statuses</option>
                  <option value="completed">Completed</option>
                  <option value="running">Running</option>
                  <option value="failed">Failed</option>
                </select>
              )}
              {query && (
                <button onClick={() => setSearch('')} className="text-xs text-muted underline underline-offset-2 hover:text-body">
                  clear
                </button>
              )}
            </div>
          )}

          <div aria-busy={loading} className={`transition-opacity ${loading && data ? 'opacity-60' : ''}`}>
            {!data && loading && <LoadingCard />}

            {!data && !loading && !error && (
              <div className="rounded-xl border border-line bg-panel px-6 py-16 text-center text-sm text-muted">
                Nothing to show for this section yet.
              </div>
            )}

            {tab === 'dashboard' && data?.totals && (
              <div className="space-y-5">
                <DashboardStats data={data} />
                <ScansTable
                  scans={data.recentScans || []}
                  total={data.totals.scans}
                  page={1}
                  pages={1}
                  pageSize={data.recentScans?.length || 0}
                  onPage={() => {}}
                  onRefresh={refresh}
                  compact
                />
              </div>
            )}

            {tab === 'scans' && data?.scans && (
              <ScansTable
                scans={data.scans}
                total={data.total}
                page={data.page}
                pages={data.pages}
                pageSize={data.pageSize}
                onPage={setPage}
                onRefresh={refresh}
                onClear={query || status ? () => setSearch('') : undefined}
              />
            )}

            {tab === 'users' && data?.users && (
              <UsersTable
                users={data.users}
                total={data.total}
                page={data.page}
                pages={data.pages}
                pageSize={data.pageSize}
                onPage={setPage}
                onRefresh={refresh}
                onClear={query ? () => setSearch('') : undefined}
              />
            )}

            {tab === 'leads' && data?.leads && (
              <LeadsTable
                leads={data.leads}
                total={data.total}
                page={data.page}
                pages={data.pages}
                pageSize={data.pageSize}
                onPage={setPage}
                onRefresh={refresh}
              />
            )}

            {tab === 'payments' && data?.payments && (
              <PaymentsTable
                payments={data.payments}
                total={data.total}
                page={data.page}
                pages={data.pages}
                pageSize={data.pageSize}
                onPage={setPage}
              />
            )}

            {tab === 'revenue' && data?.lifetime && <RevenuePanel revenue={data} />}
          </div>
        </div>
      </main>
    </div>
  );
}
