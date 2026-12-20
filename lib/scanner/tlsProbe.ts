/**
 * Does the server still accept TLS 1.0 or 1.1?
 *
 * A single TLS handshake only reports the best protocol a server is willing to negotiate —
 * always TLS 1.3 on a modern stack — so a host that also still accepts TLS 1.0/1.1 looks clean
 * even though every legacy client can reach it. The only way to know is to ask for the old
 * version explicitly. A completed handshake is proof of acceptance; an alert or timeout is not.
 *
 * `ciphers` lowers OpenSSL's security level because OpenSSL 3 refuses the legacy ciphers
 * (and therefore the legacy protocol versions) at its default level.
 */

import tls from 'node:tls';

export type LegacyTlsResult = { tls10: boolean; tls11: boolean };

const LEGACY_PROBE_CIPHERS = 'DEFAULT@SECLEVEL=0';

function acceptsVersion(
  host: string,
  port: number,
  version: 'TLSv1' | 'TLSv1.1',
  timeoutMs: number
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let timer: NodeJS.Timeout | undefined;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try {
        socket.destroy();
      } catch {}
      resolve(ok);
    };
    let socket: tls.TLSSocket;
    try {
      socket = tls.connect(
        {
          host,
          port,
          servername: /^[\d.]+$/.test(host) ? undefined : host,
          rejectUnauthorized: false,
          minVersion: version,
          maxVersion: version,
          ciphers: LEGACY_PROBE_CIPHERS,
          timeout: timeoutMs,
        },
        () => finish(true)
      );
    } catch {
      resolve(false);
      return;
    }
    socket.once('error', () => finish(false));
    socket.once('timeout', () => finish(false));
    // A hard stop in case a socket event never arrives.
    timer = setTimeout(() => finish(false), timeoutMs + 250);
  });
}

/** True when a handshake at that exact version completes. Runs the two probes in parallel. */
export async function probeLegacyTls(
  host: string,
  port: number,
  timeoutMs = 4000
): Promise<LegacyTlsResult> {
  const [tls10, tls11] = await Promise.all([
    acceptsVersion(host, port, 'TLSv1', timeoutMs),
    acceptsVersion(host, port, 'TLSv1.1', timeoutMs),
  ]);
  return { tls10, tls11 };
}

type LegacyFlags = {
  tls10?: boolean;
  tls11?: boolean;
  weakProtocols?: string[];
  beastPoodle?: boolean;
};

/** Records what the probe proved on the SSL info object the grader reads. */
export function applyLegacyTls<T extends LegacyFlags>(info: T, accepted: LegacyTlsResult): T {
  const weak = new Set(info.weakProtocols || []);
  if (accepted.tls10) {
    info.tls10 = true;
    weak.add('TLS 1.0');
  }
  if (accepted.tls11) {
    info.tls11 = true;
    weak.add('TLS 1.1');
  }
  info.weakProtocols = Array.from(weak);
  if (accepted.tls10 || accepted.tls11) info.beastPoodle = true;
  return info;
}
