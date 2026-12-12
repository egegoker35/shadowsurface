import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Pricing and plan limits | ShadowSurface',
  description:
    'Two ways to buy: self-serve plans (Free, Starter, Professional) that start scanning immediately, and a Managed period with manual review, a written report and re-verification after the fix.',
  alternates: { canonical: 'https://shadowsurface.app/pricing' },
  openGraph: {
    title: 'Pricing and plan limits | ShadowSurface',
    description:
      'Self-serve plans start scanning immediately; a Managed period adds manual review, a written report and re-verification after the fix.',
    url: 'https://shadowsurface.app/pricing',
  },
};

export default function PricingLayout({ children }: { children: ReactNode }) {
  return children;
}
