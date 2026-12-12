import Link from 'next/link';

import { LogoLockup } from '@/components/Logo';
import { LEGAL_ENTITY, legalEntityConfigured } from '@/lib/legal';

/**
 * Shared footer for every public page, so the blog, pricing and legal pages cannot drift away
 * from the landing page's navigation.
 */
export default function MarketingFooter() {
  return (
    <footer className="border-t border-line px-6 pb-10 pt-12">
      <div className="mx-auto grid max-w-[1140px] grid-cols-2 gap-8 sm:grid-cols-4">
        <div className="col-span-2 sm:col-span-1">
          <LogoLockup size={14} textClass="text-[13.5px]" />
          <p className="mt-3 max-w-[16rem] text-[13px] leading-[1.6] text-muted">
            External exposure visibility with an evidence trail behind every finding.
          </p>
        </div>
        <div>
          <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-subtle">
            Product
          </div>
          <ul className="space-y-2 text-[13.5px]">
            <li><Link href="/features" className="text-muted transition-colors hover:text-heading">Features</Link></li>
            <li><Link href="/pricing" className="text-muted transition-colors hover:text-heading">Pricing</Link></li>
            <li><Link href="/agencies" className="text-muted transition-colors hover:text-heading">For agencies</Link></li>
            <li><Link href="/register" className="text-muted transition-colors hover:text-heading">Get started</Link></li>
          </ul>
        </div>
        <div>
          <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-subtle">
            Company
          </div>
          <ul className="space-y-2 text-[13.5px]">
            <li><Link href="/about" className="text-muted transition-colors hover:text-heading">About</Link></li>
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
            {/* Required by the payment provider: a buyer has to be able to find the refund terms
                before paying, not only after. */}
            <li><Link href="/refund" className="text-muted transition-colors hover:text-heading">Refunds</Link></li>
          </ul>
        </div>
      </div>
      <div className="mx-auto mt-10 max-w-[1140px] border-t border-line pt-5 text-[12.5px] text-subtle">
        {/* A paid product sold into the EU has to name the business behind it, with an address
            someone could actually write to. Rendered only once the details exist: an empty label
            reads worse than no label, and "add later" labels do get left in production. */}
        {legalEntityConfigured && (
          <p className="mb-2 leading-relaxed">
            {LEGAL_ENTITY.name}
            {' · '}
            {LEGAL_ENTITY.address}
            {LEGAL_ENTITY.taxId ? ` · Tax no. ${LEGAL_ENTITY.taxId}` : ''}
            {' · '}
            {LEGAL_ENTITY.country}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} ShadowSurface</span>
          <span>Only domains you can verify are scanned.</span>
        </div>
      </div>
    </footer>
  );
}
