import Navbar from '@/components/Navbar';
import Link from 'next/link';
import type { Metadata } from 'next';
import MarketingFooter from '@/components/landing/MarketingFooter';

export const metadata: Metadata = {
  title: 'What Is External Exposure Management? | ShadowSurface',
  description:
    'A working guide to external exposure management: how discovery actually works, why certificate transparency logs and DNS dictionaries behave differently, what wildcard DNS does to a scan, and where inventory stops and vulnerability management begins.',
  keywords: ['external exposure management', 'asset discovery', 'asset inventory', 'cybersecurity', 'subdomain enumeration', 'certificate transparency'],
  alternates: { canonical: '/blog/what-is-attack-surface-management' },
};

export default function BlogPost() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <article className="pt-32 pb-20 px-4 max-w-3xl mx-auto">
        <p className="text-xs text-subtle mb-2">November 29, 2026 · 9 min read</p>
        <h1 className="text-[2.1rem] leading-[1.12] tracking-[-0.03em] mb-6 font-semibold">
          What Is External Exposure Management?
        </h1>
        <div className="prose prose-invert prose-slate max-w-none">
          <p className="text-body leading-relaxed mb-4">
            External exposure management is the practice of continuously discovering what an organisation
            publishes to the internet, working out what each thing is, and deciding which of it should be
            reachable at all. The output is not a screenshot of a dashboard. It is a maintained inventory
            that stays correct as infrastructure changes.
          </p>
          <p className="text-body leading-relaxed mb-4">
            The word that carries most of the weight is <em>continuously</em>. A penetration test is a
            photograph. An exposure programme is a time series. Most incidents that begin from the outside
            start on something that was not on anybody&rsquo;s list — a staging host from a project that ended
            two years ago, a subdomain pointed at a cloud service nobody cancelled, an admin panel on a
            high port that was opened &ldquo;just for the demo&rdquo;.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">Why the perimeter stopped being a list</h2>
          <p className="text-body leading-relaxed mb-4">
            Twenty years ago the external surface was roughly &ldquo;the servers in the DMZ&rdquo;, and a
            spreadsheet could describe it. Three changes broke that model:
          </p>
          <ul className="list-disc list-inside text-body space-y-2 mb-4">
            <li>
              <strong>Self-service cloud.</strong> Any engineer with the right role can publish a load
              balancer, a bucket or a database endpoint in minutes, without a change ticket reaching the
              security team.
            </li>
            <li>
              <strong>Third-party hosting on your own domain.</strong> Marketing sites live on a CDN, docs
              on a SaaS platform, status pages on another one. The DNS record is yours; the infrastructure
              is not.
            </li>
            <li>
              <strong>Ephemeral environments.</strong> Preview deployments and per-branch environments are
              created and destroyed daily. Some are forgotten while still reachable.
            </li>
          </ul>
          <p className="text-body leading-relaxed mb-4">
            The consequence: the authoritative list of &ldquo;what we own&rdquo; lives in DNS and
            certificate authorities, not in a CMDB. Any serious discovery process therefore starts where
            the internet starts — with name resolution and public certificate logs.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">Discovery: two sources, two failure modes</h2>
          <p className="text-body leading-relaxed mb-4">
            There are two broad ways to find hostnames, and they fail differently. Understanding the
            failure modes matters more than the tool names.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>Certificate transparency logs</strong> are the passive source. Every certificate a CA
            issues is published, so querying the logs for a domain returns hostnames that have ever had
            TLS — including internal-sounding names that were briefly public. This is excellent coverage
            for anything that terminates TLS, and it requires no traffic to the target at all. The failure
            mode is noise: wildcard certificates collapse hundreds of names into one entry, and log
            entries include names that were never meant to be public and were withdrawn years ago.
          </p>
          <p className="text-body leading-relaxed mb-4">
            <strong>DNS dictionaries</strong> are the active source: resolve a wordlist of common labels
            against the domain and keep whatever answers. This finds hosts that never had a certificate.
            The failure mode is wildcard DNS. If <code>*.example.com</code> resolves to a catch-all, then
            every guess &ldquo;succeeds&rdquo; and a naive scanner reports ten thousand subdomains that do
            not exist. The defence is to resolve a random label first: if a name that cannot possibly
            exist answers, the zone is wildcarded and dictionary hits are indistinguishable from fiction.
          </p>
          <p className="text-body leading-relaxed mb-4">
            There is a second, quieter failure mode worth naming: suffix matching. If a feed contains
            <code> m.yourcompany.com</code>, a plain &ldquo;ends with yourcompany.com&rdquo; check accepts
            it — even though it belongs to a different organization entirely. Every candidate has to be
            validated on a label boundary, meaning the character before the match must be a dot.
          </p>
          <p className="text-body leading-relaxed mb-4">
            ShadowSurface runs both sources and validates each result this way; the engine details are on
            the <Link href="/features" className="text-brand underline decoration-brand/40 underline-offset-2">features page</Link>.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">From name to asset</h2>
          <p className="text-body leading-relaxed mb-4">
            A hostname is not an asset. The asset is what answers when you connect to it. So the second
            stage is fingerprinting: resolve the name, check which ports answer, and read what comes back.
          </p>
          <ul className="list-disc list-inside text-body space-y-2 mb-4">
            <li>
              <strong>Service identity.</strong> A banner that says <code>Server: nginx</code> is a start,
              but the useful detail is often in a header, a generator tag or a certificate subject.
            </li>
            <li>
              <strong>TLS state.</strong> Version, cipher, issuer, and days until expiry. An expired
              certificate on a forgotten host is both a security and an availability problem.
            </li>
            <li>
              <strong>Fronting.</strong> A WAF or CDN hides the origin. Knowing that Cloudflare fronts a
              host changes how you interpret every other finding on it.
            </li>
          </ul>
          <p className="text-body leading-relaxed mb-4">
            This is also where a scanner earns or loses trust. If the fingerprint is guessed from a
            filename instead of an observed header, every downstream CVE match inherits the guess. The rule
            that keeps output usable: no finding without the response that produced it.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">Where inventory ends and vulnerability management begins</h2>
          <p className="text-body leading-relaxed mb-4">
            The two disciplines are often sold together and are not the same thing.
          </p>
          <ul className="list-disc list-inside text-body space-y-2 mb-4">
            <li>
              <strong>Inventory asks:</strong> what exists, what is it, and is it supposed to be reachable?
            </li>
            <li>
              <strong>Vulnerability management asks:</strong> of the things that exist, which are
              exploitable, and in what order do we fix them?
            </li>
          </ul>
          <p className="text-body leading-relaxed mb-4">
            A pure inventory tool will tell you a host runs an old Tomcat. It will not necessarily tell you
            whether that version is reachable from the internet in a way that matters. Conversely, a
            vulnerability scanner pointed at a subnet tells you nothing about the subdomain that resolves
            outside it. The useful product sits between them: inventory first, then map advisories only to
            software that is actually exposed and actually running.
          </p>
          <p className="text-body leading-relaxed mb-4">
            That is why the prioritisation problem is covered separately in
            <Link href="/blog/cve-priority-matrix" className="text-brand underline decoration-brand/40 underline-offset-2"> this note on CVE ranking</Link>.
          </p>

          <h2 className="text-xl font-bold mt-8 mb-3">What a working program looks like</h2>
          <ol className="list-decimal list-inside text-body space-y-2 mb-4">
            <li>
              <strong>Own the namespace.</strong> Know every domain you control, including the ones
              marketing bought and never told you about. Acquisitions are where this fails.
            </li>
            <li>
              <strong>Scan on a schedule, not on demand.</strong> Weekly is the floor for a mid-sized
              estate; daily for anything customer-facing.
            </li>
            <li>
              <strong>Diff the results.</strong> New host, new port, new certificate issuer — the change
              is the signal. A static list of two hundred assets is noise; &ldquo;one appeared
              yesterday&rdquo; is an action.
            </li>
            <li>
              <strong>Require evidence.</strong> Every finding should carry the request and the response
              that justify it, so an engineer can verify rather than argue.
            </li>
            <li>
              <strong>Close the loop.</strong> A finding that nobody is assigned to is a report, not a
              program.
            </li>
          </ol>

          <h2 className="text-xl font-bold mt-8 mb-3">A realistic starting scope</h2>
          <p className="text-body leading-relaxed mb-4">
            Teams often delay because they believe this means the whole estate at once. It does not. Start
            with the apex domain, let certificate logs fill in the history, and accept that the first
            scan will be wrong in both directions — it will miss hosts and it will include things you
            forgot you owned. That is normal and it is the point: the first scan is a baseline, not a
            verdict.
          </p>
          <p className="text-body leading-relaxed mb-4">
            The second scan is where the value appears, because now you can answer the only question that
            matters operationally: what changed since last time?
          </p>
          <p className="text-body leading-relaxed mb-4">
            If you want to see what that looks like on your own domain before committing to anything, the
            <Link href="/" className="text-brand underline decoration-brand/40 underline-offset-2"> free scan on the homepage</Link> returns
            the raw inventory — hosts, ports, services, certificates — with no account required.
          </p>
        </div>
      </article>
      <MarketingFooter />
    </div>
  );
}
