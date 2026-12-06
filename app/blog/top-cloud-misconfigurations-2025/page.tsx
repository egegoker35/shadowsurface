import Navbar from '@/components/Navbar';
import Link from 'next/link';
import type { Metadata } from 'next';
import MarketingFooter from '@/components/landing/MarketingFooter';

export const metadata: Metadata = {
  title: 'Top Cloud Misconfigurations That Expose Data | ShadowSurface',
  description:
    'The ten cloud misconfigurations that show up in real external assessments — how each one is discovered from the internet, how to verify it yourself, and what the fix looks like.',
  keywords: ['cloud misconfiguration', 'S3 bucket', 'exposed database', 'cloud security', 'AWS security', 'GCS security', 'public snapshot'],
  alternates: { canonical: '/blog/top-cloud-misconfigurations-2025' },
};

export default function BlogPost() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <article className="pt-32 pb-20 px-4 max-w-3xl mx-auto">
        <p className="text-xs text-subtle mb-2">November 29, 2026 · 10 min read</p>
        <h1 className="text-[2.1rem] leading-[1.12] tracking-[-0.03em] mb-6 font-semibold">
          Top Cloud Misconfigurations That Expose Data
        </h1>
        <div className="prose prose-invert prose-slate max-w-none">
          <p className="text-body leading-relaxed mb-4">
            Misconfiguration lists tend to be written from the inside, by people looking at a console.
            An outsider does not have the console. They have a browser, a DNS resolver and patience. This list
            is written from that side: for each mistake, what it looks like from outside, how it is found,
            how you can confirm it in a minute, and what the fix actually is.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">1. Public object storage</h2>
          <p className="text-body leading-relaxed mb-4">
            An S3 bucket or GCS bucket with public list permission. From outside it is not obvious until
            you request the bucket root: a listing returns an XML or JSON index of every object name. Even
            without listing, a guessed object path returns the file.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Confirm:</strong> request the bucket hostname directly and look for a
            <code> ListBucketResult</code> element, or a 200 with an object index. <strong>Fix:</strong>
            block public access at the account level, not per bucket — per-bucket policy is how one bucket
            gets missed.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">2. Databases with a public listener</h2>
          <p className="text-body leading-relaxed mb-4">
            MongoDB, Redis, Elasticsearch and Postgres are the usual four. From outside the signature is a
            port answering on the host&rsquo;s public IP. Redis replies to <code>PING</code> with
            <code> +PONG</code> and needs no authentication by default; Elasticsearch answers
            <code> /_cat/indices</code> with an index list; MongoDB exposes its handshake.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Confirm:</strong> a port scan against the resolved IP, then a protocol-appropriate
            read — never a write. <strong>Fix:</strong> the database belongs in a private subnet with a
            security group that has no <code>0.0.0.0/0</code> rule. This is a network fix, not a database
            fix.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">3. Admin interfaces on non-standard ports</h2>
          <p className="text-body leading-relaxed mb-4">
            A panel on 8443, 8080 or 9443 is not hidden; it is only unlinked. Certificate transparency
            logs publish the hostname, and a port sweep finds the port. The interface is usually a
            well-known product with a well-known login page, which makes the version guessable.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Confirm:</strong> the port answers and the response is a login form. <strong>Fix:</strong>
            put it behind the VPN or an identity-aware proxy, and add MFA. Moving the port is not a
            control.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">4. Forgotten staging and preview hosts</h2>
          <p className="text-body leading-relaxed mb-4">
            This is the single most common real finding, and it is not a product bug — it is a process
            gap. Staging environments frequently carry debug mode on, a weaker authentication path, or a
            copy of production data.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Confirm:</strong> the hostname resolves and serves an application, and its HTML
            differs from production (debug toolbar, different login, <code>X-Robots-Tag: noindex</code> but
            publicly reachable). <strong>Fix:</strong> authentication in front of every environment, and a
            deletion date attached to every preview deployment.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">5. Public disk snapshots and images</h2>
          <p className="text-body leading-relaxed mb-4">
            A snapshot shared publicly can be copied and mounted by anyone with an account in the same
            cloud. The data does not need to be reachable over the internet at all — which is why
            perimeter-focused reviews miss it entirely.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Confirm:</strong> this one is hard to see from outside; it usually surfaces through
            cloud posture review rather than scanning. <strong>Fix:</strong> block public sharing of
            snapshots and AMIs at the organization level.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">6. Overly permissive identity policies</h2>
          <p className="text-body leading-relaxed mb-4">
            Wildcard actions on wildcard resources. The external consequence appears later: one leaked
            key becomes the whole account. It is invisible from outside until it is not.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Confirm:</strong> query the policy documents for <code>&quot;Action&quot;: &quot;*&quot;</code>
            and <code>&quot;Resource&quot;: &quot;*&quot;</code>. <strong>Fix:</strong> permission
            boundaries and short-lived credentials; long-lived keys are the actual root cause.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">7. Missing security headers on customer-facing apps</h2>
          <p className="text-body leading-relaxed mb-4">
            No HSTS, no <code>Content-Security-Policy</code>, no <code>X-Content-Type-Options</code>. Each
            is individually minor and collectively meaningful: they are the difference between a
            cross-site scripting bug being contained and being exploited.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Confirm:</strong> read the response headers of the login page. <strong>Fix:</strong>
            set them at the edge so every service inherits them; per-app header work never stays complete.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">8. Default and shared credentials</h2>
          <p className="text-body leading-relaxed mb-4">
            Appliances, monitoring tools and CI servers ship with a default login. From outside, the tell
            is the product&rsquo;s own login page on a host that should not be public at all.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Confirm:</strong> identify the product from the page, then check its documented default
            — do not attempt authentication without authorization. <strong>Fix:</strong> rotate on install
            and add the host to an inventory with an owner.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">9. Exposed API documentation and debug endpoints</h2>
          <p className="text-body leading-relaxed mb-4">
            <code>/swagger</code>, <code>/openapi.json</code>, <code>/graphql</code> with introspection
            enabled, <code>/actuator/env</code>. These are not vulnerabilities by themselves; they are
            maps. A GraphQL endpoint with introspection on publishes every field and mutation, with no
            guessing required.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Confirm:</strong> request the path and see whether a schema is returned.
            <strong>Fix:</strong> disable introspection and debug endpoints in production; serve docs
            internally.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">10. Orphaned resources nobody owns</h2>
          <p className="text-body leading-relaxed mb-4">
            The meta-misconfiguration. A load balancer from a deprecated service, a DNS record pointing at
            a cloud provider you no longer use, a domain from an acquisition. Orphans are dangerous because
            they are unpatched, unmonitored and frequently still trusted.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Confirm:</strong> a host answers but no team claims it — the worst possible signal, and
            the most common. <strong>Fix:</strong> delete the DNS record first, then the resource. The
            record is what makes it reachable. The DNS-specific version of this problem is covered in
            <Link href="/blog/subdomain-takeover-guide" className="text-brand underline decoration-brand/40 underline-offset-2"> the subdomain takeover note</Link>.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">What an external scan can and cannot see</h2>
          <p className="text-body leading-relaxed mb-4">
            Honesty matters here. From the internet you can see: open ports, service banners, TLS state,
            HTTP headers, exposed paths, public buckets, and dangling DNS. You cannot reliably see: IAM
            policies, snapshot sharing, encryption at rest, or anything inside a private subnet without a
            VPN.
          </p>
          <p className="text-body leading-relaxed mb-4">
            That split is why external exposure review and cloud posture management are complements rather
            than substitutes. The
            external view tells you what is reachable today; the internal view tells you what an outside
            party would reach after one stolen credential.
          </p>
          <p className="text-body leading-relaxed mb-4">
            Run the outside half first. It is cheaper, it needs no agent or role, and it finds the things
            that are already public. The
            <Link href="/" className="text-brand underline decoration-brand/40 underline-offset-2"> free scan</Link> covers the
            reachable portion in a couple of minutes, and
            <Link href="/pricing" className="text-brand underline decoration-brand/40 underline-offset-2"> the plans page</Link> explains
            what continuous coverage adds.
          </p>
        </div>
      </article>
      <MarketingFooter />
    </div>
  );
}
