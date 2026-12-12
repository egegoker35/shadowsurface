import type { Metadata } from 'next';
import Link from 'next/link';
import fs from 'node:fs';
import path from 'node:path';

import Navbar from '@/components/Navbar';
import MarketingFooter from '@/components/landing/MarketingFooter';
import { FOUNDER, founderInitials } from '@/lib/founder';
import { BOOKING_HREF, BOOKING_IS_EXTERNAL, BOOKING_LABEL } from '@/lib/booking';
import { LEGAL_ENTITY, legalEntityConfigured } from '@/lib/legal';

// Per-request render so BOOKING_URL comes from the environment at runtime rather than being
// inlined at build time. See lib/booking.ts for why this is not a NEXT_PUBLIC_ variable.
export const dynamic = 'force-dynamic';

/**
 * The about page exists because a stranger is being asked to hand over a domain name. The most
 * useful thing it can do is say plainly who runs the scans, what the limits are, and how to check
 * that the person is real — not recite a founding story.
 */
export const metadata: Metadata = {
  title: 'About · ShadowSurface',
  description:
    'Who runs ShadowSurface, how the scans are run, what the product deliberately does not do, and how to verify the person behind it before you trust it with a domain.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  // Checked at build time: a missing photo must not render an <img> with a broken source.
  const hasPhoto = Boolean(FOUNDER.photo) && fs.existsSync(path.join(process.cwd(), 'public', FOUNDER.photo));

  return (
    <div className="min-h-screen bg-canvas text-body">
      <Navbar />

      <section className="relative overflow-hidden border-b border-line">
        <div aria-hidden className="ss-light pointer-events-none absolute inset-x-0 top-0 h-[380px]" />
        <div className="relative mx-auto max-w-[880px] px-6 pb-12 pt-28 sm:pt-32">
          <div className="flex flex-wrap items-center gap-5">
            {hasPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={FOUNDER.photo}
                alt={FOUNDER.name}
                className="h-20 w-20 rounded-[3px] border border-line object-cover"
              />
            ) : (
              <div
                aria-hidden
                className="flex h-20 w-20 items-center justify-center rounded-[3px] border border-line bg-panel font-mono text-[19px] font-semibold tracking-[0.04em] text-brandLight"
              >
                {founderInitials}
              </div>
            )}
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-brandLight">About</p>
              <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.03em] text-heading sm:text-[36px]">
                {FOUNDER.name}
              </h1>
              <p className="mt-1.5 text-[13px] text-muted">
                {FOUNDER.role} · {FOUNDER.location}
              </p>
            </div>
          </div>

          <p className="mt-7 max-w-[600px] text-[15.5px] leading-[1.7] text-body">
            I run every scan and write every managed report myself. ShadowSurface is a small product
            on purpose: one domain in, one honest document out, with the request and response behind
            each finding so you can check the claim instead of trusting it.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[880px] px-6 py-12">
        <section className="grid gap-6 sm:grid-cols-2">
          <div>
            <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-heading">
              Why it exists
            </h2>
            <div className="mt-4 space-y-3 text-[13.5px] leading-relaxed text-muted">
              <p>
                Most small companies do not have an exposure problem because nobody cares. They have
                one because nobody has looked: a staging host that was never taken down, a service
                reporting its exact version, a domain pointing at an old provider.
              </p>
              {FOUNDER.profiles.length > 0 && (
                <p>
                  I spent years reporting exactly this class of issue on disclosure programmes, and
                  the same handful of mistakes kept coming back. A scanner that reports only what it
                  can prove covers most of that ground without needing a human on every domain.
                </p>
              )}
              <p>{FOUNDER.goal}</p>
            </div>
          </div>

          <div>
            <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-subtle">
              What this is not
            </h2>
            <ul className="mt-4 space-y-2 text-[13px] text-muted">
              {[
                'Not a penetration test — nothing is exploited and no credentials are tested.',
                'Not a certification. A clean report is not a statement that you are secure.',
                'Not a 24/7 service. Nobody is watching a dashboard at 03:00.',
                'Not a host. You keep the domain, the data and the report.',
              ].map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-subtle" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {FOUNDER.profiles.length > 0 && (
          <section className="mt-12">
            <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-heading">
              Public record
            </h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {FOUNDER.profiles.map((p) => (
                <li key={p.href}>
                  <a
                    href={p.href}
                    target="_blank"
                    rel="noreferrer me"
                    className="block rounded-[3px] border border-line bg-panel p-4 transition-colors hover:border-brand/40"
                  >
                    <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-subtle">
                      {p.label}
                    </span>
                    <span className="mt-1 block text-[13px] font-semibold text-heading">{p.href.replace(/^https?:\/\//, '')}</span>
                    {p.note && <span className="mt-1 block text-[12px] text-muted">{p.note}</span>}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-12 rounded-[3px] border border-line bg-panel p-5">
          <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-heading">
            Who you are paying
          </h2>
          <p className="mt-3 text-[13px] leading-relaxed text-muted">
            {legalEntityConfigured && LEGAL_ENTITY
              ? `ShadowSurface is operated by ${LEGAL_ENTITY.name}. Invoices, the refund policy and the privacy policy all name the same entity.`
              : 'ShadowSurface is operated as a sole proprietorship registered in Türkiye. Invoices come from the same entity named in the terms and privacy policy.'}
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            A card payment is processed by the payment provider, never by this site. Nothing about a
            scan requires a card on file: a paid period is one charge, and the refund window is 14 days.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/terms"
              className="rounded-[3px] border border-lineStrong px-3 py-1.5 text-[12px] font-semibold text-heading transition-colors hover:border-brand/50 hover:text-brandLight"
            >
              Terms
            </Link>
            <Link
              href="/privacy"
              className="rounded-[3px] border border-lineStrong px-3 py-1.5 text-[12px] font-semibold text-heading transition-colors hover:border-brand/50 hover:text-brandLight"
            >
              Privacy
            </Link>
            <Link
              href="/refund"
              className="rounded-[3px] border border-lineStrong px-3 py-1.5 text-[12px] font-semibold text-heading transition-colors hover:border-brand/50 hover:text-brandLight"
            >
              Refund policy
            </Link>
          </div>
        </section>

        <section className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-8">
          <div>
            <h2 className="text-[16px] font-semibold text-heading">Want to talk before you scan anything?</h2>
            <p className="mt-1 text-[12.5px] text-muted">Fifteen minutes, no card, and a straight answer on fit.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href={BOOKING_HREF}
              {...(BOOKING_IS_EXTERNAL ? { target: '_blank', rel: 'noreferrer' } : {})}
              className="inline-flex h-10 items-center rounded-md bg-brand px-4 text-[13px] font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6]"
            >
              {BOOKING_LABEL}
            </a>
            <Link
              href="/agencies"
              className="inline-flex h-10 items-center rounded-md border border-lineStrong px-4 text-[13px] font-semibold text-heading transition-colors hover:border-brand/50 hover:text-brandLight"
            >
              For agencies
            </Link>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </div>
  );
}
