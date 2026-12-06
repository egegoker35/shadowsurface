/**
 * Paddle's published source addresses, used as a second gate on the notification endpoint.
 *
 * The signature check is the real control: it proves the body was produced by someone holding the
 * signing secret. This adds a cheap, independent check on where the request came from, so an
 * internet-wide POST flood costs a boolean comparison instead of an HMAC and a database lookup.
 *
 * The list is fetched, never hard-coded: Paddle publishes it as the source of truth and changes it
 * when it adds egress. A stale embedded copy would silently start rejecting real payments.
 *
 * Failure policy is deliberately asymmetric. A request is only rejected when we positively know it
 * did not come from Paddle. If the list cannot be fetched, or the address family is one this module
 * does not parse, the request is let through and the signature check still decides — dropping a
 * real payment because a third-party endpoint was briefly unreachable is the worse failure.
 */
const IPS_URL = 'https://api.paddle.com/ips';
const TTL_MS = 10 * 60 * 1000;

let cache: { ranges: string[]; at: number } | null = null;

export async function paddleIpRanges(): Promise<string[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.ranges;

  try {
    const res = await fetch(IPS_URL, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return cache?.ranges ?? [];

    const body = (await res.json().catch(() => null)) as any;
    const data = body?.data ?? {};
    const ranges: string[] = [
      ...(Array.isArray(data.ipv4_cidrs) ? data.ipv4_cidrs : []),
      ...(Array.isArray(data.ipv6_cidrs) ? data.ipv6_cidrs : []),
    ].filter((r: unknown): r is string => typeof r === 'string' && r.includes('/'));

    // An empty response must not overwrite a good cache: that would turn one bad response into a
    // window where every notification is accepted, or worse, rejected.
    if (ranges.length === 0) return cache?.ranges ?? [];

    cache = { ranges, at: Date.now() };
    return ranges;
  } catch {
    return cache?.ranges ?? [];
  }
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n > 255) return null;
    value = value * 256 + n;
  }
  return value;
}

function ipv4InCidr(ip: string, cidr: string): boolean {
  const [network, bitsRaw] = cidr.split('/');
  const bits = Number(bitsRaw);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;

  const a = ipv4ToInt(ip);
  const b = ipv4ToInt(network);
  if (a === null || b === null) return false;
  if (bits === 0) return true;

  // >>> 0 keeps the mask unsigned; JavaScript's bitwise operators work on signed 32-bit integers
  // and a /1 network would otherwise come back negative and compare wrongly.
  const mask = bits === 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0;
  return ((a & mask) >>> 0) === ((b & mask) >>> 0);
}

export type SourceVerdict = 'allowed' | 'denied' | 'unknown';

/**
 * Whether an address could be Paddle's.
 *
 * `denied` is only returned when the address is a well-formed IPv4 address and the list was
 * available — that is the one case where the evidence is strong enough to reject. Everything else
 * is `unknown`, which the caller treats as "let the signature decide".
 */
export function paddleSourceVerdict(ip: string | null | undefined, ranges: string[]): SourceVerdict {
  // Defensive on the list as well as the address: this runs in front of a payment endpoint, and a
  // throw here would turn "unknown" into a 500 that Paddle would retry forever.
  if (!ip || !Array.isArray(ranges) || ranges.length === 0) return 'unknown';

  // Behind a proxy the peer may arrive as an IPv4-mapped IPv6 address.
  const normalized = ip.trim().replace(/^::ffff:/i, '');
  const isV4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(normalized);
  const isV6 = normalized.includes(':');

  if (isV4) {
    // The shape check above accepts things like 999.1.1.1. An address we cannot parse is not
    // evidence of a mismatch, so it falls through to the signature rather than being rejected.
    if (ipv4ToInt(normalized) === null) return 'unknown';
    const v4 = ranges.filter((r) => !r.includes(':'));
    if (v4.length === 0) return 'unknown';
    return v4.some((cidr) => ipv4InCidr(normalized, cidr)) ? 'allowed' : 'denied';
  }

  if (isV6) {
    // Exact comparison only. Prefix maths over compressed IPv6 is easy to get subtly wrong, and a
    // wrong answer here rejects real payments, so an IPv6 address that is not an exact match is
    // left to the signature check.
    const v6 = ranges.filter((r) => r.includes(':')).map((r) => r.split('/')[0].toLowerCase());
    return v6.includes(normalized.toLowerCase()) ? 'allowed' : 'unknown';
  }

  return 'unknown';
}
