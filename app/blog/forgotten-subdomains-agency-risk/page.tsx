import Navbar from '@/components/Navbar';
import Link from 'next/link';
import type { Metadata } from 'next';
import MarketingFooter from '@/components/landing/MarketingFooter';

export const metadata: Metadata = {
  title: 'Forgotten Subdomains: How Agencies Inherit Risk | ShadowSurface',
  description:
    'When an agency takes over a client site it also takes over every DNS record in that zone — including the ones left behind by the previous developer. A practical checklist for the records that outlive a project.',
  keywords: [
    'agency security',
    'client domain risk',
    'dangling DNS',
    'forgotten subdomains',
    'DNS handover checklist',
    'staging subdomain exposure',
  ],
  alternates: { canonical: '/blog/forgotten-subdomains-agency-risk' },
};

/**
 * Written for the reader who is accountable for a website somebody else built. The claim the piece
 * makes is narrow on purpose: an agency inherits a zone, not a page, and the zone is larger than the
 * thing it was hired to work on. Nothing here asserts a statistic that has not been measured.
 */
export default function BlogPost() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <article className="mx-auto max-w-3xl px-4 pb-20 pt-32">
        <p className="mb-2 text-xs text-subtle">December 12, 2026 · 8 min read</p>
        <h1 className="mb-6 text-[2.1rem] font-semibold leading-[1.12] tracking-[-0.03em]">
          Forgotten Subdomains: How Agencies Inherit Risk
        </h1>

        <div className="prose prose-invert prose-slate max-w-none">
          <p className="mb-4 leading-relaxed text-body">
            A new client signs. You get the hosting login, the CMS, the domain transfer, and a brand
            guide. The site goes live three weeks later and looks better than it did. Nobody asks what
            else is in the DNS zone, because the job was the website and the website works.
          </p>
          <p className="mb-4 leading-relaxed text-body">
            That is the moment the risk changes hands. Not because anything was done wrong, but because
            a domain is not a page. It is a namespace, and everything inside it now answers under a name
            your client&apos;s customers already trust — including the records the previous developer
            created and nobody ever deleted.
          </p>

          <h2 className="mb-3 mt-8 text-xl font-bold">What you actually inherit</h2>
          <p className="mb-4 leading-relaxed text-body">
            A web project touches maybe four records: apex, <code>www</code>, a mail record, and a
            verification TXT. A zone that has been through three agencies and one in-house developer
            usually holds forty. The other thirty-six are the ones nobody scoped, because they were
            created for reasons that expired long before you arrived:
          </p>
          <ul className="mb-4 list-disc list-inside space-y-2 text-body">
            <li>
              <strong>A staging CNAME</strong> pointing at a platform trial that ended two years ago.
              The platform released the name; the record still points at it.
            </li>
            <li>
              <strong>An old CDN or image host</strong> that the previous team used before a migration.
              The CNAME was never removed because nothing broke when it stayed.
            </li>
            <li>
              <strong>A subdomain delegated to nameservers</strong> belonging to an agency that no
              longer has the account. This is the severe variant: whoever controls those nameservers
              controls the whole subtree, not one hostname.
            </li>
            <li>
              <strong>API and admin hostnames</strong> created for an integration that was cancelled,
              still resolving to a server that was never decommissioned.
            </li>
          </ul>
          <p className="mb-4 leading-relaxed text-body">
            None of these break the site. That is precisely why they survive. A record that resolves is
            never investigated, and a record nobody investigates is never removed.
          </p>

          <h2 className="mb-3 mt-8 text-xl font-bold">Why the contract does not cover it</h2>
          <p className="mb-4 leading-relaxed text-body">
            Read the scope paragraph of a typical web build. It says website: design, build, launch,
            maybe hosting. It does not say zone, and it does not say who is responsible for a record
            created in 2021 by a company that has since dissolved.
          </p>
          <p className="mb-4 leading-relaxed text-body">
            So when <code>staging.client.com</code> starts serving somebody else&apos;s content, the
            conversation goes the way it always goes. The client calls the agency, because the agency is
            the only technical contact they have. The agency points at the scope document. The client
            points at the URL bar, which shows their own domain, with a valid certificate, on a page
            that asks their customers to log in.
          </p>
          <p className="mb-4 leading-relaxed text-body">
            The scope argument is correct and useless. The domain in the address bar belongs to the
            client, the customers belong to the client, and the client is talking to you.
          </p>

          <h2 className="mb-3 mt-8 text-xl font-bold">The exposure is not only DNS</h2>
          <p className="mb-4 leading-relaxed text-body">
            A zone you have taken over also has services answering on it, and those services announce
            what they are. Two examples that cost nothing to check and are routinely missed:
          </p>
          <ul className="mb-4 list-disc list-inside space-y-2 text-body">
            <li>
              <strong>Version disclosure.</strong> A server header or a generator tag that names an
              exact version turns &ldquo;some CMS&rdquo; into &ldquo;this CMS, this release&rdquo;. If
              a matching CVE exists and the version is inside its affected range, the finding is no
              longer a guess.
            </li>
            <li>
              <strong>Missing response headers.</strong> A site can be perfectly functional with no
              HSTS, no CSP and no clickjacking protection. Nothing looks broken. The gap only matters
              on the day somebody uses it.
            </li>
          </ul>
          <p className="mb-4 leading-relaxed text-body">
            Neither of these requires an exploit to demonstrate. Both come back in the response itself,
            which means you can show the client the request and the reply rather than describing a
            theoretical problem.
          </p>

          <h2 className="mb-3 mt-8 text-xl font-bold">Before you accept a client&apos;s zone</h2>
          <p className="mb-4 leading-relaxed text-body">
            Four checks, all read-only, none of which touch the client&apos;s systems:
          </p>
          <ol className="mb-4 list-decimal list-inside space-y-2 text-body">
            <li>
              <strong>Enumerate the names.</strong> Certificate transparency logs give you the
              historical set — every hostname that ever had a certificate under that domain. Compare
              that list with the records you were told about. The difference is your risk surface.
            </li>
            <li>
              <strong>Resolve every name.</strong> A name that does not resolve is a candidate for a
              dangling record. A name that resolves to a third-party platform needs its target
              checked, not just the name.
            </li>
            <li>
              <strong>Look for delegations.</strong> Any NS record below the apex is a subtree owned by
              somebody. Find out who, in writing, before you sign.
            </li>
            <li>
              <strong>Read one response per host.</strong> Status line, server header, and whether the
              security headers are present. This takes minutes and is the difference between a
              handover conversation and a handover argument.
            </li>
          </ol>

          <h2 className="mb-3 mt-8 text-xl font-bold">The handover nobody writes</h2>
          <p className="mb-4 leading-relaxed text-body">
            The end of an engagement is where these records are created. A project closes, access is
            revoked, invoices are settled — and the zone is left exactly as it was, including the
            staging environment, the preview deployment and the integration endpoint that existed only
            for the build.
          </p>
          <p className="mb-4 leading-relaxed text-body">
            A handover document that lists the zone is worth more than one that lists the pages. At
            minimum: every record, what created it, who owns the target, and which ones may be deleted
            on a stated date. The date matters more than the list, because an undated record is a
            permanent one.
          </p>
          <p className="mb-4 leading-relaxed text-body">
            This is also the cheapest place to compete. An agency that arrives with a zone inventory
            and leaves with a handover document is doing something the previous three did not, and the
            client can see it in a document rather than taking it on faith.
          </p>

          <h2 className="mb-3 mt-8 text-xl font-bold">Scope the zone, not the page</h2>
          <p className="mb-4 leading-relaxed text-body">
            The useful reframe is small and it changes the conversation: you are not responsible for a
            website, you are responsible for a namespace that happens to contain one. Everything under
            that domain resolves to somebody, and the client will call whoever answers the phone when
            one of them stops resolving to the right place.
          </p>
          <p className="mb-4 leading-relaxed text-body">
            That is the entire argument for looking before you sign — and for writing down what you
            found, so that the day it matters you are the person who already knew.
          </p>
        </div>

        <div className="mt-12 rounded-[3px] border border-line bg-panel p-5">
          <p className="text-[13.5px] leading-relaxed text-body">
            ShadowSurface maps the zone from certificate transparency and DNS, fingerprints what answers
            on each host, and keeps the request and response behind every finding. Ownership is proven
            with a DNS TXT record before anything is scanned, and nothing is exploited.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/agencies"
              className="inline-flex h-9 items-center rounded-md bg-brand px-3.5 text-[12.5px] font-semibold text-[#04140C] transition-colors hover:bg-[#3EE0A6]"
            >
              How it works for agencies
            </Link>
            <Link
              href="/sample-report"
              className="inline-flex h-9 items-center rounded-md border border-lineStrong px-3.5 text-[12.5px] font-semibold text-heading transition-colors hover:border-brand/50 hover:text-brandLight"
            >
              See a sample report
            </Link>
          </div>
        </div>

        <p className="mt-8 text-[13px] text-subtle">
          <Link href="/blog" className="text-brandLight underline underline-offset-2">
            All notes
          </Link>
        </p>
      </article>
      <MarketingFooter />
    </div>
  );
}
