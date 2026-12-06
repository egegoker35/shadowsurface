import './globals.css';
import { ReactNode } from 'react';
import localFont from 'next/font/local';

// Typography is part of the product: without an explicit family every visitor gets their
// browser default (serif on Windows), which is why the site rendered differently per machine.
// The woff2 files live in app/fonts and are bundled by next/font/local, so neither the build
// nor the browser ever talks to a third-party font host (the Google-hosted path failed the
// container build when the font CDN was unreachable).
// Two roles only: Inter for every piece of prose and UI, JetBrains Mono for values the machine
// produced (hostnames, ports, hashes, HTTP). A third display face was tried and dropped — mixed
// families were the main reason the marketing pages looked assembled rather than designed.
const sans = localFont({
  src: './fonts/inter-var.woff2',
  weight: '100 900',
  style: 'normal',
  variable: '--font-sans',
  display: 'swap',
  fallback: ['ui-sans-serif', 'system-ui', 'Segoe UI', 'Helvetica Neue', 'Arial', 'sans-serif'],
});
const mono = localFont({
  src: './fonts/jetbrains-mono-var.woff2',
  weight: '100 800',
  style: 'normal',
  variable: '--font-mono',
  display: 'swap',
  fallback: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
});
export const metadata = {
  title: 'ShadowSurface - External Exposure Visibility Platform',
  description: 'See what your own domain exposes to the internet: subdomain discovery, service and port review, TLS and header checks, CVE matching and cloud misconfiguration detection — read-only, and only on domains you have verified you own.',
  keywords: ['external exposure management', 'asset visibility', 'cybersecurity', 'cloud security', 'subdomain enumeration', 'port scanning', 'CVE', 'cloud misconfiguration', 'security posture', 'internet-facing assets'],
  authors: [{ name: 'ShadowSurface' }],
  creator: 'ShadowSurface',
  publisher: 'ShadowSurface',
  metadataBase: new URL('https://shadowsurface.app'),
  openGraph: {
    title: 'ShadowSurface - External Exposure Visibility',
    description: 'See what your own domain exposes to the internet. Read-only scanning, verified ownership, evidence behind every finding.',
    type: 'website',
    url: 'https://shadowsurface.app',
    siteName: 'ShadowSurface',
    locale: 'en_US',
    // Without an explicit image a shared link renders as a blank card in Slack, LinkedIn
    // and X, which is the first thing a prospective buyer sees.
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'ShadowSurface — external exposure visibility' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ShadowSurface - External Exposure Visibility',
    description: 'See what your own domain exposes to the internet.',
    images: ['/og.png'],
  },
  // No site-wide canonical here. Setting one in the root layout makes every page that does
  // not override it declare "I am a duplicate of the homepage", which is exactly what
  // happened: /blog, every post, /contact and /security all pointed at the root, so search
  // engines declined to index them. Canonicals belong on the individual pages.
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
  },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ShadowSurface',
  applicationCategory: 'SecurityApplication',
  operatingSystem: 'Web',
  offers: [
    { '@type': 'Offer', price: '99', priceCurrency: 'USD', priceValidUntil: '2026-12-31', name: 'Starter Plan' },
    { '@type': 'Offer', price: '499', priceCurrency: 'USD', priceValidUntil: '2026-12-31', name: 'Professional Plan' },
    { '@type': 'Offer', price: '1999', priceCurrency: 'USD', priceValidUntil: '2026-12-31', name: 'Enterprise Plan' },
  ],
  description: 'External exposure visibility platform with automated subdomain discovery, service review, CVE mapping, and cloud misconfiguration detection. Read-only, ownership-verified.',
  url: 'https://shadowsurface.app',
  logo: 'https://shadowsurface.app/logo.svg',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className={`${sans.variable} ${mono.variable} font-sans bg-canvas text-body antialiased`}>
        {children}
      </body>
    </html>
  );
}
