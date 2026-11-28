import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'What the scanner checks | ShadowSurface',
  description:
    'Discovery, port and service fingerprinting, CVE mapping, cloud bucket checks, TLS and header hygiene — with the limits of each check stated.',
  alternates: { canonical: 'https://shadowsurface.app/features' },
  openGraph: {
    title: 'What the scanner checks | ShadowSurface',
    description:
      'Every check the engine performs — discovery, fingerprinting, CVE mapping, cloud, TLS and hygiene — with its limits.',
    url: 'https://shadowsurface.app/features',
  },
};

export default function FeaturesLayout({ children }: { children: ReactNode }) {
  return children;
}
