/**
 * A sample report on a fictional domain.
 *
 * Public product material and demo video both need a report to show, and the obvious shortcut —
 * photographing a real scan — would publish somebody's infrastructure and put a named
 * organization's weaknesses in marketing. So the data here is invented and the domain is
 * `northwind.example`, under the TLD RFC 2606 reserves for exactly this.
 *
 * The finding text and the services table mirror what the scanner actually emits; the layout is
 * the real component, not a mockup, so the page cannot drift from the deliverable it advertises.
 */
import type { Metadata } from 'next';
import { ReportView, deriveRisk, type ReportFinding, type ReportService } from '@/components/report/ReportView';

export const metadata: Metadata = {
  title: 'Sample external exposure report · ShadowSurface',
  description:
    'An example ShadowSurface report on a fictional domain: what a scan finds, how each finding is worded, and the evidence behind it.',
  alternates: { canonical: '/sample-report' },
};

const SCANNED_AT = '2026-11-28T09:14:00Z';

const FINDINGS: ReportFinding[] = [
  {
    severity: 'high',
    description:
      'Session cookie (SESSID) set without the HttpOnly flag on the authenticated area, so any script running on the page can read it',
    evidence: 'SESSID=<redacted>',
    host: 'app.northwind.example',
    port: 443,
    count: 4,
  },
  {
    severity: 'medium',
    description:
      'Five security headers missing from the response: Content-Security-Policy, Strict-Transport-Security, X-Frame-Options, X-Content-Type-Options, Referrer-Policy',
    evidence: 'HTTP/1.1 200 OK · server: nginx/1.24.0 · no CSP, no HSTS, no XFO in response headers',
    host: 'www.northwind.example',
    port: 443,
    count: 7,
  },
  {
    severity: 'medium',
    description: 'TLS 1.0 and TLS 1.1 still accepted by the origin, alongside 1.2 and 1.3',
    evidence: 'handshake negotiated: TLSv1.0 · cipher TLS_RSA_WITH_AES_128_CBC_SHA',
    host: 'api.northwind.example',
    port: 443,
  },
  {
    severity: 'medium',
    description:
      'Staging host answers on the public internet with debug output enabled and no authentication prompt',
    evidence: 'GET / → 200 · x-powered-by: Express · stack trace present in error page',
    host: 'staging.northwind.example',
    port: 443,
  },
  {
    severity: 'low',
    description: 'Server banner discloses the exact build version',
    evidence: 'server: nginx/1.24.0 (Ubuntu)',
    host: 'www.northwind.example',
    port: 80,
  },
  {
    severity: 'low',
    description: 'SPF record ends in ~all (soft fail), which reports spoofed mail but does not reject it',
    evidence: 'v=spf1 include:_spf.northwind.example ~all',
    host: 'northwind.example',
  },
  {
    severity: 'info',
    description: 'DMARC policy set to p=none: reports are collected, no enforcement',
    evidence: 'v=DMARC1; p=none; rua=mailto:dmarc@northwind.example',
    host: 'northwind.example',
  },
];

const SERVICES: ReportService[] = [
  { host: 'www.northwind.example', port: 443, service: 'https', technology: 'Next.js · nginx 1.24', tls: 'A' },
  { host: 'www.northwind.example', port: 80, service: 'http', technology: 'nginx 1.24 (redirect)', tls: '—' },
  { host: 'api.northwind.example', port: 443, service: 'https', technology: 'Node.js 20 · Express', tls: 'C' },
  { host: 'app.northwind.example', port: 443, service: 'https', technology: 'Next.js · nginx 1.24', tls: 'A' },
  { host: 'staging.northwind.example', port: 443, service: 'https', technology: 'Express (debug)', tls: 'B' },
  { host: 'staging.northwind.example', port: 22, service: 'ssh', technology: 'OpenSSH 8.9', tls: '—' },
  { host: 'mail.northwind.example', port: 25, service: 'smtp', technology: 'Postfix', tls: 'B' },
  { host: 'mail.northwind.example', port: 993, service: 'imaps', technology: 'Dovecot', tls: 'A' },
];

export default function SampleReport() {
  return (
    <>
      {/* Print-hidden: the PDF is generated from this very page, so the download strip must not
          appear inside the file it links to. */}
      <div className="no-print border-b border-line bg-panel/40">
        <div className="mx-auto flex max-w-[880px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <p className="text-[11.5px] text-muted">
            Same report as a file you can forward — two A4 pages, evidence included.
          </p>
          <a
            href="/sample-report.pdf"
            download
            className="rounded-[3px] border border-lineStrong px-2.5 py-1 text-[11.5px] font-semibold text-heading transition-colors hover:border-brand/50 hover:text-brandLight"
          >
            Download PDF
          </a>
        </div>
      </div>
      <ReportView
        data={{
          sample: true,
          target: 'northwind.example',
          scannedAt: SCANNED_AT,
          riskText: deriveRisk(FINDINGS),
          findings: FINDINGS,
          services: SERVICES,
        }}
      />
    </>
  );
}
