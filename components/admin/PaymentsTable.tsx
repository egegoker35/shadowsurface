'use client';
import Pagination from './Pagination';

const PLAN_STYLES: Record<string, string> = {
  free: 'bg-panelAlt/80 text-subtle border-line',
  starter: 'bg-info/10 text-info border-info/35',
  professional: 'bg-brand/10 text-brandLight border-brand/40',
  enterprise: 'bg-warn/10 text-warn border-warn/35',
};

/**
 * Payments are financial records: they are shown, not edited. An on-chain row links to the
 * transaction on TronScan so the amount and recipient can be checked independently of this
 * dashboard; a card row has no public explorer, so it shows the processor checkout reference
 * instead of a link that would lead nowhere.
 */
export default function PaymentsTable({
  payments,
  total,
  page,
  pages,
  pageSize,
  onPage,
}: {
  payments: any[];
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
        <div>
          <h3 className="text-sm font-semibold text-heading">Payments</h3>
          <p className="mt-0.5 text-xs text-muted">Card (Paddle) and verified USDT (TRC20) payments</p>
        </div>
        <span className="rounded-md border border-brand/35 bg-brand/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-brand">
          {total} total
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-panelAlt/40 text-[10px] uppercase tracking-[0.12em] text-muted">
            <tr>
              <th className="px-6 py-3 font-semibold">Customer</th>
              <th className="px-6 py-3 font-semibold">Plan</th>
              <th className="px-6 py-3 font-semibold">Amount</th>
              <th className="px-6 py-3 font-semibold">Transaction</th>
              <th className="px-6 py-3 font-semibold">Date</th>
            </tr>
          </thead>
          <tbody>
            {payments.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-16 text-center text-sm text-muted">
                  No payments recorded.
                </td>
              </tr>
            )}
            {payments.map((p: any) => (
              <tr key={p.id} className="border-b border-line transition-colors hover:bg-panelAlt/25">
                <td className="px-6 py-3.5 text-heading">{p.email}</td>
                <td className="px-6 py-3.5">
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize border ${PLAN_STYLES[p.plan] || PLAN_STYLES.starter}`}>
                    {p.plan}
                  </span>
                </td>
                <td className="px-6 py-3.5 font-mono text-brand">${Number(p.amount || 0).toLocaleString()}</td>
                <td className="px-6 py-3.5">
                  {/* Card rows carry a processor reference (`paddle:txn_...` or `stripe:cs_...`), not a
                      chain hash. Only the second form belongs on TronScan; matching `stripe:` alone sent
                      every Paddle payment to a TronScan page for a transaction that does not exist. */}
                  {/^(paddle|stripe):/.test(String(p.txHash || '')) ? (
                    <span className="inline-flex items-center gap-2" title={p.txHash}>
                      <span className="rounded-[3px] border border-info/35 bg-info/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-info">
                        Card
                      </span>
                      <span className="font-mono text-[11px] text-muted">
                        {String(p.txHash).replace(/^(paddle|stripe):/, '').slice(0, 14)}…
                      </span>
                    </span>
                  ) : (
                    <a
                      href={`https://tronscan.org/#/transaction/${p.txHash}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[11px] text-info hover:text-info underline decoration-info/40 underline-offset-2"
                      title={p.txHash}
                    >
                      {String(p.txHash).slice(0, 10)}…{String(p.txHash).slice(-6)}
                    </a>
                  )}
                </td>
                <td className="px-6 py-3.5 text-xs text-muted">
                  {new Date(p.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pages={pages} total={total} shown={pageSize} onPage={onPage} />
    </div>
  );
}
