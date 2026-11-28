import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Pricing and plan limits | ShadowSurface',
  description:
    'Free, Starter, Professional and Enterprise plans. Compare scan frequency, port coverage, seat count and API access before you start.',
  alternates: { canonical: 'https://shadowsurface.app/pricing' },
  openGraph: {
    title: 'Pricing and plan limits | ShadowSurface',
    description:
      'Compare scan frequency, port coverage, seat count and API access across the four ShadowSurface plans.',
    url: 'https://shadowsurface.app/pricing',
  },
};

export default function PricingLayout({ children }: { children: ReactNode }) {
  return children;
}
