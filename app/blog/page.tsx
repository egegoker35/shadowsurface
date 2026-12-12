import Navbar from '@/components/Navbar';
import Link from 'next/link';
import type { Metadata } from 'next';
import MarketingFooter from '@/components/landing/MarketingFooter';

export const metadata: Metadata = {
  title: 'Blog | ShadowSurface - External Exposure & Cloud Security',
  description: 'Notes on external exposure, cloud security misconfigurations, dangling DNS and CVE prioritisation — written from the asset owner side.',
  keywords: ['external exposure', 'asset visibility', 'cloud security blog', 'subdomain takeover', 'CVE prioritisation', 'security notes'],
  alternates: { canonical: '/blog' },
};

const posts = [
  {
    slug: 'forgotten-subdomains-agency-risk',
    title: 'Forgotten Subdomains: How Agencies Inherit Risk',
    date: '2026-12-12',
    excerpt:
      'When you take over a client site you also take over every DNS record in that zone — including the ones left behind by the previous developer.',
    tag: 'Agencies',
    dot: 'bg-brand',
    label: 'text-brandLight',
  },
  {
    slug: 'what-is-attack-surface-management',
    title: 'What Is External Exposure Management?',
    date: '2025-04-28',
    excerpt: 'A complete guide to understanding what your own domain exposes, and why continuous review matters.' ,
    tag: 'Primer',
    dot: 'bg-brand',
    label: 'text-brandLight',
  },
  {
    slug: 'top-cloud-misconfigurations-2025',
    title: 'Top 10 Cloud Misconfigurations in 2025',
    date: '2025-04-25',
    excerpt: 'Public S3 buckets, open databases and exposed APIs: the assets most often reachable from outside without anyone intending it.' ,
    tag: 'Cloud',
    dot: 'bg-info',
    label: 'text-info',
  },
  {
    slug: 'subdomain-takeover-guide',
    title: 'How Subdomain Takeovers Happen',
    date: '2025-04-20',
    excerpt: 'Why dangling DNS records are one of the most common ways a domain ends up pointing somewhere it should not, and how to prevent it.' ,
    tag: 'DNS',
    dot: 'bg-warn',
    label: 'text-warn',
  },
  {
    slug: 'cve-priority-matrix',
    title: 'Prioritizing CVEs: Not All Vulnerabilities Are Equal',
    date: '2025-04-15',
    excerpt: 'How to build a risk-based approach to vulnerability management instead of chasing every CVE.',
    tag: 'Risk',
    dot: 'bg-warn',
    label: 'text-warn',
  },
];

function ReadArrow() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-3 w-3">
      <path d="M2.5 8h10M9 4.5 12.5 8 9 11.5" />
    </svg>
  );
}

export default function BlogPage() {
  return (
    <div className="min-h-screen bg-canvas text-body">
      <Navbar />

      <section className="px-6 pb-20 pt-24 sm:pt-28">
        <div className="mx-auto max-w-[900px]">
          <div className="flex items-center gap-3 font-mono text-[10.5px] uppercase tracking-[0.18em] text-subtle">
            <span className="text-brandLight">Writing</span>
            <span aria-hidden className="h-px w-5 bg-brand/40" />
            <span>{posts.length} notes</span>
          </div>
          <h1 className="mt-5 max-w-2xl text-[2.4rem]  leading-[1.08] tracking-[-0.02em]  sm:text-[3rem] font-semibold">
            Field notes on the external surface
          </h1>
          <p className="mt-5 max-w-xl text-[14.5px] leading-[1.75] text-muted">
            Working notes on discovery, fingerprinting and the evidence rules this scanner runs on.
            Each piece is written against the engine, not against a slide deck.
          </p>

          <div className="mt-12 border-t border-line">
            {posts.map((post) => (
              <article
                key={post.slug}
                className="group grid gap-x-10 gap-y-3 border-b border-line py-7 sm:grid-cols-[150px_1fr]"
              >
                <div className="sm:pt-1">
                  <p className="font-mono text-[10.5px] text-subtle">{post.date}</p>
                  <p className="mt-2 flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">
                    <span aria-hidden className={`h-1.5 w-1.5 ${post.dot}`} />
                    <span className={post.label}>{post.tag}</span>
                  </p>
                </div>
                <div>
                  <h2 className="text-[1.45rem]  leading-snug tracking-[-0.01em]  font-semibold">
                    <Link href={`/blog/${post.slug}`} className="transition-colors group-hover:text-brandLight">
                      {post.title}
                    </Link>
                  </h2>
                  <p className="mt-2 max-w-[36rem] text-[13.5px] leading-[1.75] text-muted">{post.excerpt}</p>
                  <Link
                    href={`/blog/${post.slug}`}
                    className="mt-3 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-subtle transition-colors group-hover:text-brandLight"
                  >
                    Read note
                    <ReadArrow />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
