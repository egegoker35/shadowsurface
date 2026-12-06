import type { Metadata } from 'next';
import LandingClient from '@/components/landing/LandingClient';

/**
 * The landing page body is a client component (it owns the demo form state), and a client
 * component cannot export metadata. This thin server wrapper exists so the homepage can
 * declare its own canonical title/description instead of inheriting whatever the root layout
 * happens to say — inheriting is what previously made every page point at the homepage.
 */
export const metadata: Metadata = {
  title: 'ShadowSurface - External Exposure Visibility Platform',
  description:
    'See what your own domain exposes to the internet: subdomain discovery, service and port review, TLS and header checks, CVE matching and cloud misconfiguration detection — read-only, and only on domains you have verified you own.',
  alternates: { canonical: '/' },
};

export default function Page() {
  return <LandingClient />;
}
