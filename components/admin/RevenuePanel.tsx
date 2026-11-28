'use client';

const PLAN_TONE: Record<string, string> = {
  free: 'bg-line',
  starter: 'bg-info',
  professional: 'bg-brand',
  enterprise: 'bg-warn',
};

function money(n: number) {
  return `$${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function monthLabel(ym: string) {
  const [y, m] = ym.split('-');
  const d = new Date(Number(y), Number(m) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export default function RevenuePanel({ revenue }: { revenue: any }) {
  const months: Array<{ month: string; amount: number; count: number }> = revenue?.byMonth || [];
  const byPlan: Array<{ plan: string; amount: number; count: number }> = revenue?.byPlan || [];
  const lifetime = revenue?.lifetime || { amount: 0, count: 0 };
  const peak = Math.max(1, ...months.map((m) => m.amount));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-panel/80 border border-brand/30 rounded-lg p-6">
          <div className="text-[11px] font-mono font-medium uppercase tracking-[0.14em] text-subtle">Lifetime revenue</div>
          <div className="text-[28px] font-semibold tracking-[-0.02em] text-brandLight mt-2.5">{money(lifetime.amount)}</div>
          <div className="text-xs text-muted mt-2">{lifetime.count} payment(s)</div>
        </div>
        <div className="bg-panel/80 border border-line rounded-lg p-6">
          <div className="text-[11px] font-mono font-medium uppercase tracking-[0.14em] text-subtle">Average payment</div>
          <div className="text-[26px] font-semibold text-heading mt-2.5">
            {money(lifetime.count ? lifetime.amount / lifetime.count : 0)}
          </div>
          <div className="text-xs text-muted mt-2">Across all plans</div>
        </div>
        <div className="bg-panel/80 border border-line rounded-lg p-6">
          <div className="text-[11px] font-mono font-medium uppercase tracking-[0.14em] text-subtle">Best month</div>
          <div className="text-[26px] font-semibold text-heading mt-2.5">
            {months.length ? money(Math.max(...months.map((m) => m.amount))) : money(0)}
          </div>
          <div className="text-xs text-muted mt-2">
            {months.length ? monthLabel(months.reduce((a, b) => (a.amount >= b.amount ? a : b)).month) : 'No payments yet'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-panel/80 border border-line rounded-lg p-6">
          <h3 className="text-sm font-bold text-heading mb-4">Monthly revenue</h3>
          {months.length === 0 ? (
            <p className="text-sm text-muted">No payments recorded yet.</p>
          ) : (
            <ul className="space-y-3">
              {months.map((m) => (
                <li key={m.month} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-subtle">{monthLabel(m.month)}</span>
                    <span className="font-mono text-heading">
                      {money(m.amount)} <span className="text-body">· {m.count}</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-panelAlt overflow-hidden">
                    <span className="block h-full bg-brand/25" style={{ width: `${(m.amount / peak) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-panel/80 border border-line rounded-lg p-6">
          <h3 className="text-sm font-bold text-heading mb-4">Revenue by plan</h3>
          {byPlan.length === 0 ? (
            <p className="text-sm text-muted">No payments recorded yet.</p>
          ) : (
            <ul className="space-y-3">
              {byPlan.map((p) => (
                <li key={p.plan} className="flex items-center gap-3 text-xs">
                  <span className={`h-2 w-2 rounded-full ${PLAN_TONE[p.plan] || 'bg-line'}`} />
                  <span className="text-subtle capitalize w-24">{p.plan}</span>
                  <span className="text-heading font-mono">{money(p.amount)}</span>
                  <span className="text-body ml-auto">{p.count} sale(s)</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
