import Navbar from '@/components/Navbar';
import Link from 'next/link';
import type { Metadata } from 'next';
import MarketingFooter from '@/components/landing/MarketingFooter';

export const metadata: Metadata = {
  title: 'How Subdomain Takeovers Happen (And How to Detect One) | ShadowSurface',
  description:
    'The mechanics of subdomain takeover: which DNS records are dangerous, how a dangling CNAME is detected from outside, why the provider error page is the fingerprint, and how to prevent the class of bug entirely.',
  keywords: ['subdomain takeover', 'dangling DNS', 'DNS security', 'CNAME', 'attack vector', 'bug bounty'],
  alternates: { canonical: '/blog/subdomain-takeover-guide' },
};

export default function BlogPost() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <article className="pt-32 pb-20 px-4 max-w-3xl mx-auto">
        <p className="text-xs text-subtle mb-2">November 29, 2026 · 8 min read</p>
        <h1 className="text-[2.1rem] leading-[1.12] tracking-[-0.03em] mb-6 font-semibold">
          How Subdomain Takeovers Happen
        </h1>
        <div className="prose prose-invert prose-slate max-w-none">
          <p className="text-body leading-relaxed mb-4">
            A subdomain takeover is what happens when a DNS record still points at a service you no longer
            control, and somebody else claims that service. The domain is yours. The content is not.
          </p>
          <p className="text-body leading-relaxed mb-4">
            It is one of the few vulnerability classes where nothing has to be broken into. There is no
            payload, no memory corruption, no injection. The misconfiguration <em>is</em> the weakness, and
            the whole attack consists of registering an account.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">The mechanic, step by step</h2>
          <ol className="list-decimal list-inside text-body space-y-2 mb-4">
            <li>
              A team publishes <code>status.example.com</code> as a CNAME to
              <code> example-status.herokuapp.com</code>.
            </li>
            <li>
              The project moves on. The Heroku app is deleted, but the DNS record is not, because DNS lives
              in a different system owned by a different team.
            </li>
            <li>
              The CNAME now points at a name that no longer exists at the provider. Requests to
              <code> status.example.com</code> return the provider&rsquo;s &ldquo;no such app&rdquo; page.
            </li>
            <li>
              Somebody else creates a new app with that exact name — providers allocate names first-come,
              first-served — and the record now resolves to infrastructure they control.
            </li>
          </ol>
          <p className="text-body leading-relaxed mb-4">
            From that point, <code>status.example.com</code> serves third-party content from a domain your
            customers trust and your certificate covers.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">Why the impact is bigger than it looks</h2>
          <ul className="list-disc list-inside text-body space-y-2 mb-4">
            <li>
              <strong>Cookies.</strong> If a cookie is scoped to <code>.example.com</code>, the subdomain
              can read and set it. Session fixation and cookie tossing become possible.
            </li>
            <li>
              <strong>Phishing with a valid certificate.</strong> A wildcard certificate covers the taken
              subdomain, so the browser shows no warning. This is the difference between a phishing link
              that looks wrong and one that does not.
            </li>
            <li>
              <strong>CSP and CORS bypass.</strong> If your policy allows <code>*.example.com</code> as a
              script source or an allowed origin, the taken host inherits that trust.
            </li>
            <li>
              <strong>Reputation.</strong> The domain in the URL bar is yours. Abuse reports, blocklist
              entries and customer complaints arrive at your door.
            </li>
          </ul>

          <h2 className="text-xl font-bold mt-8 mb-3">How to detect one from outside</h2>
          <p className="text-body leading-relaxed mb-4">
            Detection is a three-step chain, and each step removes a category of false positive. This is
            also why &ldquo;dangling DNS&rdquo; scanners produce so much noise: they stop after step one.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Step 1 — resolve the record.</strong> If the subdomain is a CNAME, follow it and record
            the target. A CNAME that points inside your own zone is not interesting; a CNAME that points at
            a third-party hostname is the candidate set.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Step 2 — check whether the target still exists.</strong> Resolve the target hostname
            itself. If it does not resolve at all, the provider has released the name and the record is
            dangling. This alone is a strong signal, but not proof: some providers keep the name reserved.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Step 3 — read the response.</strong> Request the subdomain over HTTP and look at what
            comes back. Providers have recognisable &ldquo;unclaimed&rdquo; pages — a specific 404 body, a
            specific error string. That response is the fingerprint, and it is the only thing that
            distinguishes &ldquo;dangling and claimable&rdquo; from &ldquo;dangling and reserved&rdquo;.
          </p>
          <p className="text-body leading-relaxed mb-4">
            A finding that stops at step 2 is a hypothesis. A finding that includes the step 3 response is
            evidence. The difference matters when you hand it to the engineer who owns the record and who
            will quite reasonably ask &ldquo;are you sure?&rdquo;
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">The records that actually cause this</h2>
          <ul className="list-disc list-inside text-body space-y-2 mb-4">
            <li>
              <strong>CNAME to a platform</strong> — the classic. Heroku, GitHub Pages, Vercel, Netlify,
              Azure, Shopify, Fastly. Anything where a name is allocated on signup.
            </li>
            <li>
              <strong>CNAME to object storage</strong> — S3 website endpoints, GCS, Azure Blob. Deleting
              the bucket leaves the name free.
            </li>
            <li>
              <strong>Dangling NS delegation</strong> — the worst variant. If a subdomain is delegated to
              nameservers you no longer control, a third party controls the entire subtree, not one name.
            </li>
            <li>
              <strong>A records to released IPs</strong> — less common, but a released elastic IP can be
              reallocated to another cloud tenant.
            </li>
          </ul>

          <h2 className="text-xl font-bold mt-8 mb-3">Prevention that survives team changes</h2>
          <ol className="list-decimal list-inside text-body space-y-2 mb-4">
            <li>
              <strong>Delete the DNS record before the resource.</strong> Make it the first step of the
              decommission checklist, not the last. The record is what makes the host reachable.
            </li>
            <li>
              <strong>Keep a claim on the name.</strong> If a service must be retired but the record has to
              stay, leave a placeholder deployment in place rather than freeing the name.
            </li>
            <li>
              <strong>Inventory third-party CNAMEs.</strong> Every CNAME pointing outside your zone is an
              external dependency. That list should be short and reviewed.
            </li>
            <li>
              <strong>Monitor continuously.</strong> This class of bug reappears every time someone
              decommissions a service, which is to say constantly. A quarterly review will always be out of
              date.
            </li>
          </ol>

          <h2 className="text-xl font-bold mt-8 mb-3">Where this sits in a scan</h2>
          <p className="text-body leading-relaxed mb-4">
            Subdomain takeover detection is a natural by-product of discovery: you already have every
            hostname from certificate logs and DNS, so resolving each CNAME and reading the response costs
            one request per candidate. ShadowSurface reports the chain — record, target, and the response
            body that proves the name is unclaimed — so the finding is actionable rather than alarming.
          </p>
          <p className="text-body leading-relaxed mb-4">
            If you want to see the shape of the output, the
            <Link href="/" className="text-brand underline decoration-brand/40 underline-offset-2"> free scan</Link> includes DNS
            and CNAME analysis for the apex and its immediate children. For the discovery side more
            broadly, see
            <Link href="/blog/what-is-attack-surface-management" className="text-brand underline decoration-brand/40 underline-offset-2"> what external exposure management covers</Link>.
          </p>
        </div>
      </article>
      <MarketingFooter />
    </div>
  );
}
