'use client';

const PLAN_ORDER = ['free', 'starter', 'professional', 'enterprise'];

const PLAN_TONE: Record<string, string> = {
  free: 'bg-line',
  starter: 'bg-lineStrong',
  professional: 'bg-brand',
  enterprise: 'bg-brandLight',
};

function money(n: number) {
  return `$${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

/**
 * Overview cards. Every value comes from the API's count/aggregate queries; nothing here
 * is derived from the length of a paginated list, which is what made the old dashboard
 * report "total leads" as the number of rows it happened to receive.
 */
export default function DashboardStats({ data }: { data: any }) {
  const t = data?.totals || {};
  const plans: Array<{ plan: string; count: number }> = data?.usersByPlan || [];
  const planTotal = plans.reduce((sum, p) => sum + p.count, 0) || 1;
  const risk = data?.risk30d || {};

  const cards = [
    { label: 'Revenue', value: money(t.revenue), sub: `${money(t.revenue30d)} in the last 30 days`, tone: 'text-heading' },
    { label: 'Users', value: (t.users ?? 0).toLocaleString(), sub: `${t.expiredPaid ?? 0} paid plan(s) expired`, tone: 'text-heading' },
    { label: 'Scans', value: (t.scans ?? 0).toLocaleString(), sub: `${t.scans30d ?? 0} in the last 30 days`, tone: 'text-heading' },
    { label: 'Leads', value: (t.leads ?? 0).toLocaleString(), sub: `${t.pendingLeads ?? 0} awaiting review`, tone: 'text-heading' },
    { label: 'Payments', value: (t.payments ?? 0).toLocaleString(), sub: `${t.payments30d ?? 0} in the last 30 days`, tone: 'text-heading' },
    { label: 'Schedules', value: (t.activeScheduled ?? 0).toLocaleString(), sub: 'Active recurring scans', tone: 'text-heading' },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-line bg-panel p-4 sm:p-6">
            <div className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-subtle sm:text-[11px]">{c.label}</div>
            <div className={`mt-2 text-[22px] font-semibold tracking-tight sm:mt-2.5 sm:text-[26px] ${c.tone}`}>{c.value}</div>
            <div className="mt-1.5 text-[11px] text-muted sm:mt-2 sm:text-xs">{c.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-panel p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-heading">Organizations by plan</h3>
            <span className="text-[11px] text-muted">{planTotal} total</span>
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-panelAlt mb-4">
            {PLAN_ORDER.map((plan) => {
              const count = plans.find((p) => p.plan === plan)?.count || 0;
              return count > 0 ? (
                <span key={plan} className={PLAN_TONE[plan]} style={{ width: `${(count / planTotal) * 100}%` }} />
              ) : null;
            })}
          </div>
          <ul className="space-y-2">
            {PLAN_ORDER.map((plan) => {
              const count = plans.find((p) => p.plan === plan)?.count || 0;
              return (
                <li key={plan} className="flex items-center gap-2.5 text-xs">
                  <span className={`h-2 w-2 rounded-full ${PLAN_TONE[plan]}`} />
                  <span className="text-subtle capitalize w-24">{plan}</span>
                  <span className="text-heading font-semibold">{count}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="rounded-xl border border-line bg-panel p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-heading">Scan verdicts, last 30 days</h3>
            <span className="text-[11px] text-muted">completed only</span>
          </div>
          <ul className="space-y-2.5">
            {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INCONCLUSIVE'].map((label) => (
              <li key={label} className="flex items-center justify-between text-xs">
                <span className="text-subtle">{label}</span>
                <span className="font-mono text-heading">{risk[label] ?? 0}</span>
              </li>
            ))}
            {risk.UNKNOWN ? (
              <li className="flex items-center justify-between text-xs">
                <span className="text-muted">no verdict recorded</span>
                <span className="font-mono text-muted">{risk.UNKNOWN}</span>
              </li>
            ) : null}
          </ul>
        </div>
      </div>

      <SystemChecks config={data?.config} />
    </div>
  );
}

/**
 * Configuration that silently disables a customer-facing flow. Both rows are computed
 * from live settings in the admin API, so a warning clears as soon as the value is fixed.
 */
function SystemChecks({ config }: { config?: any }) {
  const payments = config?.payments;
  const email = config?.email;

  const rows: Array<{ label: string; ok: boolean; detail: string }> = [];

  if (payments) {
    rows.push({
      label: 'USDT payments',
      ok: !!payments.valid,
      detail: payments.valid
        ? `Recipient ${payments.address}`
        : `Recipient address is invalid (${payments.reason || 'unknown reason'}) - USDT checkout is paused`,
    });

    if (payments.card) {
      const card = payments.card;
      // Named from what the server actually resolved, so this row cannot claim Stripe while Paddle
      // is the processor that would receive the money.
      const name = card.provider === 'paddle' ? 'Paddle' : card.provider === 'stripe' ? 'Stripe' : 'Card';
      rows.push({
        label: 'Card payments',
        ok: !!card.enabled && !!card.webhook,
        detail: !card.enabled
          ? `No ${name === 'Card' ? 'card processor' : name} credentials - the pricing page hides the card option and asks buyers to email instead`
          : !card.webhook
            ? `${name} is configured but its notification signing secret is missing - a card payment would be taken and never activate a plan`
            : `${name} hosted checkout; plans activate only from the signed notification`,
      });
    }
  }

  if (email) {
    const shared = email.provider === 'resend' && email.sharedSender;
    rows.push({
      label: 'Transactional email',
      ok: email.provider !== 'none' && !shared,
      detail:
        email.provider === 'none'
          ? 'No provider configured - verification and password-reset mail cannot be delivered'
          : shared
            ? `Resend shared sender (${email.from || 'onboarding@resend.dev'}) only reaches the account owner - verify a domain to mail customers`
            : `Sending through ${email.provider} as ${email.from}`,
    });
  }

  if (!rows.length) return null;

  return (
    <div className="rounded-xl border border-line bg-panel p-5 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold text-heading">System checks</h3>
        <span className="text-[11px] text-muted">{rows.filter((r) => !r.ok).length} warning(s)</span>
      </div>
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.label} className="flex items-start gap-3 text-xs">
            <span
              className={`mt-1 h-2 w-2 shrink-0 rounded-full ${row.ok ? 'bg-brand' : 'bg-warn'}`}
            />
            <span className="min-w-0">
              <span className="text-heading font-semibold">{row.label}</span>
              <span className={`block mt-0.5 break-words ${row.ok ? 'text-muted' : 'text-warn'}`}>
                {row.detail}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
