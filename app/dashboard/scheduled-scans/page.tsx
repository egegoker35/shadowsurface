'use client';
import { useEffect, useState } from 'react';
import { useLiveRefresh } from '@/lib/useLiveRefresh';

const CRON_OPTIONS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

const SCAN_TYPES = ['subdomain','port','cve','cloud','full'];

export default function ScheduledScansPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [scanType, setScanType] = useState('full');
  const [cron, setCron] = useState('daily');
  const [error, setError] = useState('');
  const token = typeof window !== 'undefined' ? localStorage.getItem('ss_token') : null;

  const fetchItems = async () => {
    const res = await fetch('/api/scheduled-scans', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    if (res.ok) { const d = await res.json(); setItems(d.scheduledScans || []); }
    setLoading(false);
  };

  useEffect(() => { if (token) fetchItems(); }, [token]);
  useLiveRefresh(fetchItems);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/scheduled-scans', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, target, scanType, cron }),
    });
    if (res.ok) {
      setName(''); setTarget(''); setError(''); fetchItems();
    } else {
      const d = await res.json().catch(() => ({}));
      setError(d.error || 'Could not create the schedule.');
    }
  };

  const del = async (id: string) => {
    await fetch(`/api/scheduled-scans?id=${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    fetchItems();
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Scheduled Scans</h1>
      </div>
      <div className="bg-panel border border-line rounded-xl p-6 mb-6">
        <h2 className="text-lg font-semibold mb-4">New Scheduled Scan</h2>
        <form onSubmit={create} className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" required className="px-3 py-2 rounded-lg bg-canvas border border-line text-heading" />
          <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="example.com" required className="px-3 py-2 rounded-lg bg-canvas border border-line text-heading" />
          <select value={scanType} onChange={(e) => setScanType(e.target.value)} className="px-3 py-2 rounded-lg bg-canvas border border-line text-heading">
            {SCAN_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={cron} onChange={(e) => setCron(e.target.value)} className="px-3 py-2 rounded-lg bg-canvas border border-line text-heading">
            {CRON_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <button type="submit" className="px-4 py-2 rounded-lg bg-brand hover:bg-[#3EE0A6] text-[#04140C] font-semibold">Create</button>
        </form>
        {error && <p className="mt-3 text-sm text-sev-critical">{error}</p>}
        <p className="mt-3 text-xs text-muted">The server checks for due schedules every minute. Each run creates a normal scan, counts toward your monthly limit and uses the scan type your plan includes.</p>
      </div>
      {loading ? <p className="text-subtle">Loading...</p> : items.length === 0 ? <p className="text-subtle">No scheduled scans.</p> : (
        <div className="bg-panel border border-line rounded-xl overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-subtle uppercase border-b border-line"><tr><th className="px-6 py-3">Name</th><th className="px-6 py-3">Target</th><th className="px-6 py-3">Type</th><th className="px-6 py-3">Frequency</th><th className="px-6 py-3">Next Run</th><th className="px-6 py-3">Last Run</th><th className="px-6 py-3 text-right">Actions</th></tr></thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.id} className="border-b border-line">
                  <td className="px-6 py-3 font-medium">{s.name}</td>
                  <td className="px-6 py-3 text-brand">{s.target}</td>
                  <td className="px-6 py-3 capitalize">{s.scanType}</td>
                  <td className="px-6 py-3 capitalize">{s.cron}</td>
                  <td className="px-6 py-3 text-subtle">{s.nextRun ? new Date(s.nextRun).toLocaleString() : '-'}</td>
                  <td className="px-6 py-3 text-subtle">
                    {s.lastRun ? (
                      s.lastScanId ? <a href={`/dashboard/scans/${s.lastScanId}`} className="text-brand hover:underline">{new Date(s.lastRun).toLocaleString()}</a> : new Date(s.lastRun).toLocaleString()
                    ) : 'Never'}
                  </td>
                  <td className="px-6 py-3 text-right"><button onClick={() => del(s.id)} className="text-sev-critical text-xs hover:underline">Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
