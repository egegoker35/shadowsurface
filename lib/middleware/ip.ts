/**
 * Pure address helpers with no I/O, so unit tests can import them without opening a
 * Redis connection (lib/middleware/security pulls in the rate limiter).
 */

// Cloudflare publishes these ranges at https://www.cloudflare.com/ips-v4 and /ips-v6.
// The origin is only reachable through Cloudflare in production, so the TCP peer seen by
// the app is a Cloudflare edge address rather than the visitor.
const CLOUDFLARE_RANGES = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
];

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    value = value * 256 + n;
  }
  return value;
}

function parseIpv6(input: string): number[] | null {
  let value = input.trim().toLowerCase();
  const zone = value.indexOf('%');
  if (zone !== -1) value = value.slice(0, zone);

  // An embedded IPv4 tail (::ffff:1.2.3.4) occupies the last two 16-bit groups.
  const v4 = value.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const int = ipv4ToInt(v4[1]);
    if (int === null) return null;
    const hi = Math.floor(int / 65536).toString(16);
    const lo = (int % 65536).toString(16);
    value = value.slice(0, value.length - v4[1].length) + `${hi}:${lo}`;
  }

  const halves = value.split('::');
  if (halves.length > 2) return null;
  const parseGroups = (s: string) =>
    s ? s.split(':').map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN)) : [];
  const head = parseGroups(halves[0]);
  const tail = halves.length === 2 ? parseGroups(halves[1]) : [];
  if ([...head, ...tail].some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff)) return null;

  if (halves.length === 1) return head.length === 8 ? head : null;
  const missing = 8 - head.length - tail.length;
  if (missing < 1) return null;
  return [...head, ...new Array(missing).fill(0), ...tail];
}

const parsedRanges = CLOUDFLARE_RANGES.map((cidr) => {
  const [base, prefixRaw] = cidr.split('/');
  const prefix = Number(prefixRaw);
  const v4 = ipv4ToInt(base);
  if (v4 !== null) {
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    return { v4: true as const, base: v4 >>> 0, mask, prefix };
  }
  return { v4: false as const, base: parseIpv6(base) || [], prefix };
});

/** True when the address belongs to Cloudflare's published edge network. */
export function isCloudflareIp(ip: string): boolean {
  const value = (ip || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!value) return false;
  const v4 = ipv4ToInt(value);
  if (v4 !== null) {
    const int = v4 >>> 0;
    return parsedRanges.some((r) => r.v4 && ((int & r.mask) >>> 0) === r.base);
  }
  const v6 = parseIpv6(value);
  if (!v6) return false;
  return parsedRanges.some((r) => {
    if (r.v4) return false;
    const full = Math.floor(r.prefix / 16);
    const rem = r.prefix % 16;
    for (let i = 0; i < full; i++) if (v6[i] !== r.base[i]) return false;
    if (rem) {
      const mask = (0xffff << (16 - rem)) & 0xffff;
      if ((v6[full] & mask) !== (r.base[full] & mask)) return false;
    }
    return true;
  });
}

/**
 * Real client IP.
 *
 * Every rate limiter used the raw X-Forwarded-For header as its bucket key. Any client
 * can send that header, so an attacker could rotate the value per request and never hit
 * a limit - which turned login and admin-login brute-force protection into decoration.
 *
 * The site is served through Cloudflare in front of DigitalOcean App Platform, so
 * DO-Connecting-IP is the Cloudflare edge that opened the connection, not the visitor:
 * using it keyed every limiter to a shared edge address, which throttled unrelated
 * users together and hid real abuse. When the peer is a Cloudflare address, the visitor
 * is taken from CF-Connecting-IP, which Cloudflare overwrites on every request. Any other
 * peer (direct origin access) is used as-is, so a spoofed CF header cannot rotate buckets.
 */
export function clientIp(headers: Headers): string {
  const peer = (headers.get('do-connecting-ip') || '').trim();
  if (peer) {
    if (isCloudflareIp(peer)) {
      const visitor = (headers.get('cf-connecting-ip') || '').trim();
      if (visitor && !isPrivateIp(visitor)) return visitor;
    }
    return peer;
  }
  const xff = headers.get('x-forwarded-for');
  if (xff) {
    // Behind an unknown proxy the last hop appended to X-Forwarded-For is the one the
    // client cannot forge.
    const parts = xff.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  const realIp = headers.get('x-real-ip');
  if (realIp && realIp.trim()) return realIp.trim();
  return 'unknown';
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local, cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // multicast + reserved
  return false;
}

/**
 * True for loopback, private, link-local, CGNAT, multicast and reserved addresses.
 * A scanner that connects to a customer's hostname must resolve it first; without this
 * check, a hostname pointing at 10.0.0.5 or 169.254.169.254 turns the product into an
 * internal-network scanner.
 */
export function isPrivateIp(ip: string): boolean {
  let value = (ip || '').trim().toLowerCase();
  if (!value) return true;
  if (value.startsWith('[') && value.endsWith(']')) value = value.slice(1, -1);
  const zone = value.indexOf('%');
  if (zone !== -1) value = value.slice(0, zone);

  if (value === '::' || value === '::1') return true;
  if (value.startsWith('::ffff:')) return isPrivateIpv4(value.slice(7));
  if (/^[0-9.]+$/.test(value)) return isPrivateIpv4(value);
  if (value.includes(':')) {
    if (value.startsWith('fc') || value.startsWith('fd')) return true; // unique local
    if (value.startsWith('fe8') || value.startsWith('fe9') || value.startsWith('fea') || value.startsWith('feb')) return true; // link-local
    if (value.startsWith('ff')) return true; // multicast
    return false;
  }
  return true; // not an address at all: treat as unusable
}
