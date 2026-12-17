import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// App Router handlers parse the whole JSON body before any schema check runs, so a public
// endpoint would happily buffer a multi-megabyte payload from an unauthenticated caller.
// Every mutating API request in this app is a small JSON document, so anything larger is
// refused before it is parsed.
const MAX_API_BODY_BYTES = 1_000_000;

/** Every response leaving this app carries the same browser-facing protections. */
function harden(response: NextResponse): NextResponse {
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  response.headers.set('X-DNS-Prefetch-Control', 'off');
  // Stops another origin from keeping a window handle to the dashboard (tab-nabbing) and
  // blocks legacy Flash/PDF cross-domain policy files.
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  response.headers.set('X-Permitted-Cross-Domain-Policies', 'none');
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');

  // Tightened CSP — no unsafe-eval, unsafe-inline kept for Next.js client hydration.
  //
  // Paddle's checkout is a script from cdn.paddle.com that mounts its payment form in an iframe on
  // its own origin, and it talks to its API from the browser. Without these three entries the
  // page loads, the button is clickable, and nothing happens: the script is silently blocked and
  // no error reaches the user. Prices and card entry stay inside Paddle's frame, so this grants no
  // more than the checkout itself needs.
  response.headers.set(
    'Content-Security-Policy',
    "default-src 'self'; " +
      // A wildcard rather than cdn.paddle.com: sandbox traffic loads the same assets from
      // sandbox-cdn.paddle.com, and a policy that names only the live host works in production and
      // fails in sandbox — the worst possible split.
      "script-src 'self' 'unsafe-inline' https://*.paddle.com; " +
      // The SDK pulls its own stylesheet from that CDN. Without style-src the script loads and the
      // checkout opens with no styling at all — readable in a screenshot, unusable in a browser.
      "style-src 'self' 'unsafe-inline' https://*.paddle.com; " +
      "img-src 'self' data: https:; " +
      "font-src 'self' data: https://*.paddle.com; " +
      "connect-src 'self' https://apilist.tronscanapi.com https://paddle.com https://*.paddle.com; " +
      "frame-src https://paddle.com https://*.paddle.com; " +
      "frame-ancestors 'none'; base-uri 'self'; form-action 'self';"
  );

  // Strip infrastructure-identifying headers added by hosting provider
  response.headers.delete('x-do-app-origin');
  response.headers.delete('x-do-orig-status');
  response.headers.delete('x-do-request-id');
  response.headers.delete('x-powered-by');
  response.headers.delete('server');
  return response;
}

export function middleware(req: NextRequest) {
  // One hostname for the product. Both www and the apex answered 200 with a canonical tag
  // pointing at the apex, which tells search engines the right URL but leaves two live origins
  // for anything keyed on host. A permanent redirect makes the canonical tag true rather than
  // advisory, and keeps cookies and analytics from splitting across two hosts.
  const host = (req.headers.get('host') || '').toLowerCase();
  if (host.startsWith('www.')) {
    const url = req.nextUrl.clone();
    url.protocol = 'https:';
    url.host = host.slice(4);
    // nextUrl carries the container's listening port (3000) behind the proxy; without clearing
    // it the redirect would send visitors to shadowsurface.app:3000, which does not exist.
    url.port = '';
    return harden(NextResponse.redirect(url, 308));
  }

  if (req.nextUrl.pathname.startsWith('/api/') && ['POST', 'PUT', 'PATCH'].includes(req.method)) {
    const declared = Number(req.headers.get('content-length') || 0);
    if (Number.isFinite(declared) && declared > MAX_API_BODY_BYTES) {
      return harden(NextResponse.json({ error: 'Request body too large' }, { status: 413 }));
    }
  }

  return harden(NextResponse.next());
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)'],
};
