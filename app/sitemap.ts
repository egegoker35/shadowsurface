import { MetadataRoute } from 'next';

/**
 * Google ignores <lastmod> once it proves unreliable, and a value of `new Date()` on every
 * entry means every request (or deploy) claims the whole site changed. That teaches the
 * crawler to distrust the field. These are the dates the pages actually last changed;
 * bump them when the content does.
 */
const CHANGED = {
  legal: '2026-11-29',
  marketing: '2026-11-29',
  security: '2026-11-29',
};

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.APP_URL || 'https://shadowsurface.app';
  return [
    { url: `${base}/`, lastModified: new Date(CHANGED.marketing), changeFrequency: 'weekly', priority: 1.0 },
    { url: `${base}/pricing`, lastModified: new Date(CHANGED.marketing), changeFrequency: 'monthly', priority: 0.9 },
    { url: `${base}/features`, lastModified: new Date(CHANGED.marketing), changeFrequency: 'monthly', priority: 0.9 },
    // Sales surfaces: the sample report is the single most-linked asset in outreach, and the
    // agency page is the only entry point aimed at a buyer who manages other people's domains.
    { url: `${base}/sample-report`, lastModified: new Date('2026-12-12'), changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/agencies`, lastModified: new Date('2026-12-12'), changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/about`, lastModified: new Date('2026-12-12'), changeFrequency: 'yearly', priority: 0.5 },
    { url: `${base}/security`, lastModified: new Date(CHANGED.security), changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/blog`, lastModified: new Date(CHANGED.marketing), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${base}/blog/forgotten-subdomains-agency-risk`, lastModified: new Date('2026-12-12'), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/blog/what-is-attack-surface-management`, lastModified: new Date('2026-11-29'), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/blog/top-cloud-misconfigurations-2025`, lastModified: new Date('2026-11-29'), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/blog/subdomain-takeover-guide`, lastModified: new Date('2026-11-29'), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/blog/cve-priority-matrix`, lastModified: new Date('2026-11-29'), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/contact`, lastModified: new Date(CHANGED.legal), changeFrequency: 'yearly', priority: 0.5 },
    { url: `${base}/privacy`, lastModified: new Date(CHANGED.legal), changeFrequency: 'yearly', priority: 0.3 },
    { url: `${base}/terms`, lastModified: new Date(CHANGED.legal), changeFrequency: 'yearly', priority: 0.3 },
    { url: `${base}/refund`, lastModified: new Date(CHANGED.legal), changeFrequency: 'yearly', priority: 0.3 },
  ];
}
