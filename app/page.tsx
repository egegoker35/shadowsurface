import type { Metadata } from 'next';
import LandingClient from '@/components/landing/LandingClient';

/**
 * The landing page body is a client component (it owns the demo form state), and a client
 * component cannot export metadata. This thin server wrapper exists so the homepage can
 * declare its own canonical title/description instead of inheriting whatever the root layout
 * happens to say — inheriting is what previously made every page point at the homepage.
 */
export const metadata: Metadata = {
  title: 'ShadowSurface - Cloud Attack Surface Intelligence Platform',
  description:
    'Discover, monitor, and secure your external attack surface with automated subdomain enumeration, port scanning, CVE mapping, and cloud misconfiguration detection.',
  alternates: { canonical: '/' },
};

export default function Page() {
  return <LandingClient />;
}
