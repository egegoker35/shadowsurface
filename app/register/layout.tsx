import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Create an account | ShadowSurface',
  description:
    'Create a ShadowSurface workspace. The free plan covers subdomain discovery and the top 10 ports, with no card required.',
  alternates: { canonical: 'https://shadowsurface.app/register' },
};

export default function RegisterLayout({ children }: { children: ReactNode }) {
  return children;
}
