import Link from 'next/link';
import Navbar from '@/components/Navbar';
import MarketingFooter from '@/components/landing/MarketingFooter';

export const metadata = {
  title: 'Page not found | ShadowSurface',
  description: 'The page you requested does not exist. Browse the product, pricing or documentation instead.',
};

const LINKS = [
  { href: '/', label: 'Home', body: 'What the scanner does and how a scan runs.' },
  { href: '/features', label: 'Features', body: 'Every check the engine performs, and its limits.' },
  { href: '/pricing', label: 'Pricing', body: 'Plan limits for ports, scans and seats.' },
  { href: '/contact', label: 'Contact', body: 'Report a wrong finding or ask about a retainer.' },
];

export default function NotFound() {
  return (
    <div className="min-h-screen bg-canvas text-body">
      <Navbar />
      <section className="px-6 pb-20 pt-32">
        <div className="mx-auto max-w-[880px]">
          <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-brandLight">404</p>
          <h1 className="mt-3 font-serif text-[2.3rem] font-normal leading-[1.1] tracking-[-0.02em] text-heading sm:text-[2.9rem]">
            This page is not part of the surface.
          </h1>
          <p className="mt-4 max-w-xl text-[16px] leading-[1.7] text-body">
            The address you opened does not exist, or it has moved. Nothing was scanned and no data was
            changed. Pick a destination below.
          </p>

          <dl className="mt-10 grid gap-px border border-line bg-line sm:grid-cols-2">
            {LINKS.map((l) => (
              <div key={l.href} className="bg-panel p-5">
                <dt>
                  <Link
                    href={l.href}
                    className="text-[15px] font-semibold text-heading underline decoration-brand/25 underline-offset-4 hover:decoration-brand"
                  >
                    {l.label}
                  </Link>
                </dt>
                <dd className="mt-1.5 text-[13.5px] leading-[1.6] text-muted">{l.body}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-8 text-[13px] text-muted">
            Signed in?{' '}
            <Link href="/dashboard" className="font-medium text-brandLight underline underline-offset-4">
              Go to the workspace
            </Link>
            .
          </p>
        </div>
      </section>
      <MarketingFooter />
    </div>
  );
}
