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

  // Tightened CSP — removed unsafe-eval, kept unsafe-inline for Next.js client hydration
  response.headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https://apilist.tronscanapi.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self';");

  // Strip infrastructure-identifying headers added by hosting provider
  response.headers.delete('x-do-app-origin');
  response.headers.delete('x-do-orig-status');
  response.headers.delete('x-do-request-id');
  response.headers.delete('x-powered-by');
  response.headers.delete('server');
  return response;
}

export function middleware(req: NextRequest) {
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
