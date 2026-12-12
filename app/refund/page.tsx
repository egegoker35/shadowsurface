import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import MarketingFooter from '@/components/landing/MarketingFooter';

export const metadata: Metadata = {
  title: 'Refund & Cancellation Policy | ShadowSurface',
  description:
    'How refunds and the EU/UK 14-day withdrawal right work for a ShadowSurface 30-day plan, and how to request one.',
  alternates: { canonical: '/refund' },
};

/**
 * Refund and cancellation terms.
 *
 * This page exists because a payment provider will not approve a paid product without one, and
 * because the previous Terms said "all sales are final" — which is not lawful for consumers in
 * the EU and UK, who have a 14-day right of withdrawal for digital services. Writing the policy
 * to match what is actually offered, rather than the most defensive wording available, is also
 * what keeps a chargeback from turning into a dispute.
 *
 * The page body has always said "It is not a subscription". The meta description said
 * "subscriptions", so the search result contradicted the page it linked to; it now says what
 * the body says.
 */
export default function RefundPage() {
  return (
    <div className="min-h-screen bg-canvas text-body">
      <Navbar />
      <div className="mx-auto max-w-3xl px-4 pb-20 pt-32">
        <h1 className="mb-3 text-[2.1rem] font-semibold leading-[1.12] tracking-[-0.03em]">
          Refund &amp; Cancellation Policy
        </h1>
        <p className="mb-8 text-sm text-muted">Last updated: 12 December 2026</p>

        <div className="space-y-7 leading-relaxed">
          <section className="rounded-lg border border-line bg-panel px-5 py-4">
            <p className="text-sm">
              <span className="font-semibold text-heading">In one line:</span> 14 days to ask for a
              full refund on a first purchase, nothing is ever charged automatically, and we do not
              argue about a refund if the product did not do what this site says it does.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-heading">1. What you are buying</h2>
            <p>
              A self-serve plan is a <strong>single 30-day period</strong>, paid once. It is not a
              subscription: it does not renew automatically, no card is stored for future charges,
              and there is nothing to cancel at the end. When the 30 days end, the account returns
              to the Free plan unless you buy another period.
            </p>
            <p className="mt-2">
              The <strong>Managed retainer</strong> is the one recurring product: invoiced monthly,
              continuing month to month until either side gives 15 days&apos; notice. It is billed by
              invoice rather than charged to a stored card, so no payment is taken without a new
              invoice being issued first.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-heading">2. 14-day money-back guarantee</h2>
            <p>
              If you are not satisfied with a first purchase, ask for a refund within{' '}
              <strong>14 days of the payment date</strong> and you get the full amount back. You do
              not have to give a reason. Refunds of later purchases are considered case by case,
              usually when the plan was bought twice by mistake or the service was unavailable for a
              significant part of the period.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-heading">
              3. Right of withdrawal (EU, EEA and UK consumers)
            </h2>
            <p>
              As a consumer you have a statutory right to withdraw from a digital service within 14
              days of purchase. Because the plan gives immediate access to scan results, you are
              asked at checkout to consent to immediate delivery — but that consent does not remove
              the 14-day refund described above, which is deliberately the same length and needs no
              justification.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-heading">4. How to request a refund</h2>
            <p>
              Email <span className="text-brandLight">billing@shadowsurface.app</span> from the
              address on the account, with the plan name and the payment date. If you paid by card,
              the receipt from the payment provider contains a transaction id that speeds this up.
            </p>
            <p className="mt-2">
              We reply within two business days. Approved refunds are sent back to the original
              payment method. Card refunds are usually visible within 5–10 business days, depending
              on the bank; that delay is the bank&apos;s, not ours.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-heading">5. Who processes the payment</h2>
            <p>
              Card payments are handled by a third-party payment provider acting as merchant of
              record. The provider is named at checkout and on the invoice: it appears on your
              statement, calculates and remits any sales tax or VAT due, and issues the invoice. A
              refund is issued through that provider, back to the same payment method.
            </p>
            <p className="mt-2">
              Crypto payments (USDT) are settled on-chain and cannot be reversed by us once
              confirmed. A refund for a crypto payment is sent to the same wallet address you paid
              from, minus the network fee.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-heading">6. Cancelling</h2>
            <p>
              Self-serve plans have nothing to cancel: they do not auto-renew, and the account
              returns to Free on its own when the 30 days end.
            </p>
            <p className="mt-2">
              For a Managed retainer, email billing@shadowsurface.app and the retainer stops at the
              end of the 15-day notice period. The month already invoiced is not refunded pro rata
              because that month&apos;s work has already been scheduled, and nothing further is
              invoiced after it.
            </p>
            <p className="mt-2">
              If you want the account deleted before the period ends, ask and it is done — deleting
              the account ends access immediately, and any refund still follows the rules above.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-heading">7. When a refund is not given</h2>
            <p>
              Two cases, both narrow: a payment made more than 14 days ago on a repeat purchase
              where the service worked as described, and an account closed for breaking the{' '}
              <Link href="/terms" className="text-brandLight underline underline-offset-2">
                Terms of Service
              </Link>{' '}
              — for example scanning domains you do not own or have permission to test.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-heading">8. Contact</h2>
            <p>
              Billing questions: <span className="text-brandLight">billing@shadowsurface.app</span>
              . Legal questions: <span className="text-brandLight">legal@shadowsurface.app</span>.
            </p>
          </section>
        </div>
      </div>
      <MarketingFooter />
    </div>
  );
}
