import Link from 'next/link';
import Navbar from '@/components/Navbar';
import MarketingFooter from '@/components/landing/MarketingFooter';

// A published security contact that bounces is worse than an honest one: a researcher who
// reports to a dead address gives up. Inbound mail for the domain is live (MX verified, all
// aliases accept mail), so this is the address a researcher can actually reach.
const SECURITY_EMAIL = 'security@shadowsurface.app';

export const metadata = {
  title: 'Security & Trust — ShadowSurface',
  description:
    'How ShadowSurface protects customer data: encryption, access control, data retention, subprocessors, and how to report a vulnerability.',
  alternates: { canonical: '/security' },
};

const CONTROLS: Array<{ title: string; body: string }> = [
  {
    title: 'Encryption in transit',
    body: 'Every request to the platform is served over TLS 1.2+ with HSTS enabled, includeSubDomains and preload. Certificates are issued and renewed automatically.',
  },
  {
    title: 'Passwords and sessions',
    body: 'Passwords are stored as bcrypt hashes, never in plaintext. Sessions are signed JWTs with an expiry, and signing a token requires a server-held secret that is not exposed to the browser.',
  },
  {
    title: 'Workspace isolation',
    body: 'Every scan, domain, API key, webhook and report belongs to one organization. Database queries are scoped by organization id, so a member of one workspace cannot read or cancel another workspace\'s data, even with a valid session.',
  },
  {
    title: 'Least privilege by default',
    body: 'Invited members can be restricted to read-only access. Read-only accounts are refused at every write endpoint, not only in the interface.',
  },
  {
    title: 'Admin access',
    body: 'The operator console uses a separate sign-in and a separate token scope. A normal user session is rejected by every admin endpoint.',
  },
  {
    title: 'Scanning boundaries',
    body: 'Scans are black-box and unauthenticated: we read what is publicly reachable. We do not log into your systems, do not exploit findings, and do not touch other tenants\' infrastructure. Targets that resolve to private or link-local addresses are refused.',
  },
  {
    title: 'Abuse protection',
    body: 'Authentication, password reset, public forms and scan creation are rate limited per IP and per account. Repeated failed sign-ins trigger a temporary lockout.',
  },
  {
    title: 'Request handling',
    body: 'API request bodies are size-capped before parsing, and server-side errors are logged rather than returned to the client, so database or configuration details are never exposed.',
  },
];

const DATA: Array<[string, string]> = [
  ['What we store', 'Account details (email, organization name), the targets you choose to scan, and the results of those scans.'],
  ['What we never store', 'Passwords in plaintext, payment card numbers, or credentials for your systems. We do not ask for them and do not accept them.'],
  ['Who can see scan data', 'Members of your organization, and platform operators for support and abuse handling. We do not sell or share it.'],
  ['Retention', 'Scan results stay until you delete them or close the workspace. Deleting a workspace removes its scans, domains, keys and webhooks.'],
  ['Backups', 'The managed database keeps automated daily backups with a short retention window.'],
  ['Subprocessors', 'DigitalOcean (hosting, managed PostgreSQL/Redis), Cloudflare (DNS, CDN, DDoS protection), Creem (card payments) and Resend (transactional email). Each processes data on our instructions under a data processing agreement; the privacy policy lists them with their location.'],
];

export default function SecurityPage() {
  return (
    <div className="min-h-screen bg-canvas text-body">
      <Navbar />
      <div className="mx-auto max-w-3xl px-4 pb-24 pt-32">
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">Trust</p>
        <h1 className="mb-4 text-[2.1rem] font-semibold leading-[1.12] tracking-[-0.03em] text-heading">
          Security &amp; Trust
        </h1>
        <p className="mb-10 text-[15px] leading-relaxed text-muted">
          ShadowSurface maps what your organization exposes to the internet, which means we handle a
          sensitive picture of your infrastructure. This page describes how that data is protected and
          what you can expect from us. It is a plain statement of current practice, not a certification.
        </p>

        <section className="mb-12">
          <h2 className="mb-5 text-lg font-semibold text-heading">Controls</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {CONTROLS.map((c) => (
              <div key={c.title} className="rounded-xl border border-line bg-panel p-4">
                <h3 className="mb-1.5 text-[13.5px] font-semibold text-heading">{c.title}</h3>
                <p className="text-[12.5px] leading-relaxed text-muted">{c.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-12">
          <h2 className="mb-5 text-lg font-semibold text-heading">Data handling</h2>
          <dl className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {DATA.map(([k, v]) => (
              <div key={k} className="grid gap-1 bg-panel px-4 py-3.5 sm:grid-cols-[180px_1fr] sm:gap-4">
                <dt className="text-[12.5px] font-semibold text-heading">{k}</dt>
                <dd className="text-[12.5px] leading-relaxed text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mb-12">
          <h2 className="mb-3 text-lg font-semibold text-heading">Reporting a vulnerability</h2>
          <p className="mb-3 text-[14px] leading-relaxed text-muted">
            If you believe you have found a security issue in ShadowSurface, tell us before publishing it.
            We will confirm receipt, investigate, and keep you updated until it is resolved.
          </p>
          <ul className="mb-4 space-y-1.5 text-[13px] text-muted">
            <li>• Email <span className="font-medium text-heading">{SECURITY_EMAIL}</span> with steps to reproduce.</li>
            <li>• Do not access, modify or exfiltrate other customers&apos; data. Use your own workspace to demonstrate impact.</li>
            <li>• Do not run denial-of-service tests or automated scans against our infrastructure.</li>
            <li>• Give us a reasonable window to fix the issue before disclosure.</li>
          </ul>
          <p className="text-[13px] text-muted">
            Machine-readable contact information is published at{' '}
            <Link href="/.well-known/security.txt" className="text-brand underline decoration-brand/40 underline-offset-2">
              /.well-known/security.txt
            </Link>
            .
          </p>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold text-heading">Questions</h2>
          <p className="text-[14px] leading-relaxed text-muted">
            For a security questionnaire, data processing agreement, or architecture questions before a
            purchase, write to <span className="font-medium text-heading">{SECURITY_EMAIL}</span>{' '}
            or use the <Link href="/contact" className="text-brand underline decoration-brand/40 underline-offset-2">contact page</Link>.
          </p>
        </section>
      </div>
      <MarketingFooter />
    </div>
  );
}
