import Link from 'next/link';

/**
 * Shared footer for every public page, so the blog, pricing and legal pages cannot drift away
 * from the landing page's navigation.
 */
export default function MarketingFooter() {
  return (
    <footer className="border-t border-line px-6 pb-10 pt-12">
      <div className="mx-auto grid max-w-[1140px] grid-cols-2 gap-8 sm:grid-cols-4">
        <div className="col-span-2 sm:col-span-1">
          <div className="flex items-center gap-2.5">
            <span aria-hidden className="grid h-[14px] w-[14px] grid-cols-2 gap-[2.5px]">
              <span className="bg-heading" />
              <span className="bg-brand" />
              <span className="bg-brand/45" />
              <span className="bg-heading/70" />
            </span>
            <span className="text-[13.5px] font-semibold tracking-[-0.01em] text-heading">
              ShadowSurface
            </span>
          </div>
          <p className="mt-3 max-w-[16rem] text-[13px] leading-[1.6] text-muted">
            External attack surface management with an evidence trail behind every finding.
          </p>
        </div>
        <div>
          <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-subtle">
            Product
          </div>
          <ul className="space-y-2 text-[13.5px]">
            <li><Link href="/features" className="text-muted transition-colors hover:text-heading">Features</Link></li>
            <li><Link href="/pricing" className="text-muted transition-colors hover:text-heading">Pricing</Link></li>
            <li><Link href="/register" className="text-muted transition-colors hover:text-heading">Get started</Link></li>
          </ul>
        </div>
        <div>
          <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-subtle">
            Company
          </div>
          <ul className="space-y-2 text-[13.5px]">
            <li><Link href="/blog" className="text-muted transition-colors hover:text-heading">Blog</Link></li>
            <li><Link href="/contact" className="text-muted transition-colors hover:text-heading">Contact</Link></li>
          </ul>
        </div>
        <div>
          <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-subtle">
            Legal
          </div>
          <ul className="space-y-2 text-[13.5px]">
            <li><Link href="/security" className="text-muted transition-colors hover:text-heading">Security</Link></li>
            <li><Link href="/privacy" className="text-muted transition-colors hover:text-heading">Privacy</Link></li>
            <li><Link href="/terms" className="text-muted transition-colors hover:text-heading">Terms</Link></li>
          </ul>
        </div>
      </div>
      <div className="mx-auto mt-10 flex max-w-[1140px] flex-col gap-2 border-t border-line pt-5 text-[12.5px] text-subtle sm:flex-row sm:items-center sm:justify-between">
        <span>© {new Date().getFullYear()} ShadowSurface</span>
        <span>Only domains you can verify are scanned.</span>
      </div>
    </footer>
  );
}
