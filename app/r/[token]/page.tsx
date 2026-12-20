/**
 * A report a prospect can actually open.
 *
 * This is the page that makes outreach work: without an account, someone who received a cold
 * email can read the scan of their own domain. Two rules follow from that:
 *
 *  1. It must never leak anything beyond the scan itself. No org name, no user, no other scans,
 *     no internal ids — a token grants access to exactly one report.
 *  2. It must be honest. The wording says what was observed and nothing more, because a public
 *     page claiming "critical vulnerability" is a liability, not marketing.
 *
 * Rendering is server-side from the database, so the token is never exchanged for a session and
 * there is no client fetch that could be replayed against another scan. The markup lives in
 * components/report/ReportView so the sample page renders exactly the same thing.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { looksLikeShareToken } from '@/lib/share';
import { ReportView, deriveRisk, type ReportFinding, type ReportService } from '@/components/report/ReportView';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// A shared report is private to whoever holds the link. Indexing it would publish a customer's
// infrastructure to search engines, so every page under /r is excluded at the tag level too.
export const metadata: Metadata = {
  title: 'External exposure report · ShadowSurface',
  robots: { index: false, follow: false, nocache: true },
};

function normaliseSeverity(value: unknown): string {
  const s = String(value || '').toLowerCase();
  return ['critical', 'high', 'medium', 'low', 'info'].includes(s) ? s : 'info';
}

/** The engine writes findings in a few places; the public report reads all of them. */
function collectFindings(result: any, assets: any[]): ReportFinding[] {
  const out: ReportFinding[] = [];
  const push = (f: any, host?: string, port?: number) => {
    if (!f || typeof f !== 'object') return;

    // Session cookies are identifiers. The engine stores the raw Set-Cookie value as evidence,
    // which is fine inside the authenticated dashboard but not on a page handed to a third
    // party: the cookie name is the finding, its value is a secret.
    const isCookie = /cookie/i.test(String(f.type || ''));
    let description = f.description || f.title || f.message;
    let evidence = f.evidence ? String(f.evidence) : undefined;

    if (isCookie) {
      // Keep the engine's distinction: the HttpOnly finding is medium, the SameSite one is low.
      // Rewriting every cookie finding as "without the HttpOnly flag" listed the SameSite issue
      // twice under that wording.
      const cookieName = String(f.evidence || '').split('=')[0].trim().slice(0, 60);
      const raw = String(f.description || f.title || '');
      const missing = /samesite/i.test(raw) ? 'SameSite attribute' : /httponly/i.test(raw) ? 'HttpOnly flag' : null;
      description = missing
        ? `Session cookie${cookieName ? ` (${cookieName})` : ''} set without the ${missing}`
        : raw || `Session cookie${cookieName ? ` (${cookieName})` : ''} misconfigured`;
      evidence = cookieName ? `${cookieName}=<redacted>` : undefined;
    }

    if (!description) return;
    out.push({
      type: f.type,
      severity: normaliseSeverity(f.severity),
      description: String(description).slice(0, 400),
      evidence: evidence ? evidence.slice(0, 300) : undefined,
      host: host || f.host,
      port: port ?? f.port,
    });
  };

  for (const f of Array.isArray(result?.findings) ? result.findings : []) push(f);

  for (const a of assets) {
    const host = a.subdomain || a.domain;
    for (const f of Array.isArray(a.findings) ? a.findings : []) push(f, host, a.port);
    for (const v of Array.isArray(a.webVulns) ? a.webVulns : []) {
      push(
        {
          severity: v.severity,
          description: v.title || v.type || 'Web vulnerability',
          evidence: v.evidence,
          type: v.type,
        },
        host,
        a.port
      );
    }
  }

  // One line per distinct weakness on a host, with a count, instead of once per response that
  // happened to carry it. Keyed on the observation rather than the internal type, because the
  // same missing-header set arrives as both `missing_header` and `missing_security_headers`.
  const byKey = new Map<string, ReportFinding>();
  for (const f of out) {
    const key = `${f.severity}|${f.description}|${f.host || ''}`;
    const existing = byKey.get(key);
    if (existing) existing.count = (existing.count || 1) + 1;
    else byKey.set(key, { ...f, count: 1 });
  }

  const rank = ['critical', 'high', 'medium', 'low', 'info'];
  return [...byKey.values()].sort((a, b) => rank.indexOf(a.severity || 'info') - rank.indexOf(b.severity || 'info'));
}

export default async function SharedReport({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!looksLikeShareToken(token)) notFound();

  const link = await prisma.shareLink.findUnique({
    where: { token },
    include: { scan: { include: { assets: true } } },
  });

  if (!link) notFound();
  if (link.revokedAt) notFound();
  if (link.expiresAt.getTime() < Date.now()) notFound();

  const scan = link.scan;
  if (scan.status !== 'completed') notFound();

  // Counting is best-effort: a failure here must not deny the reader the report.
  prisma.shareLink
    .update({ where: { id: link.id }, data: { views: { increment: 1 } } })
    .catch(() => {});

  const result = (scan.resultJson && typeof scan.resultJson === 'object' ? scan.resultJson : {}) as any;
  const assets: any[] = Array.isArray(result.assets) && result.assets.length ? result.assets : (scan.assets as any[]);
  const findings = collectFindings(result, assets);

  // Rows where a port actually answers, most exposed first.
  const services: ReportService[] = assets
    .filter((a) => a.port)
    .sort((a, b) => (b.riskScore || 0) - (a.riskScore || 0))
    .slice(0, 40)
    .map((a) => ({
      host: a.subdomain || a.domain,
      port: a.port,
      service: a.service,
      technology: a.technology,
      tls: a.sslGrade || a.ssl,
    }));

  return (
    <ReportView
      data={{
        target: scan.target,
        scannedAt: scan.createdAt,
        riskText: deriveRisk(findings, result.riskLevel || result.overallRisk),
        findings,
        services,
        expiresAt: link.expiresAt,
        limitations: Array.isArray(result?.executiveSummary?.scanLimitations)
          ? (result.executiveSummary.scanLimitations as string[]).slice(0, 4)
          : undefined,
      }}
    />
  );
}
