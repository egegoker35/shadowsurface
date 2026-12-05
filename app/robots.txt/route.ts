import { NextResponse } from 'next/server';

export async function GET() {
  const url = process.env.NEXT_PUBLIC_APP_URL || 'https://shadowsurface.app';
  return new NextResponse(
    // /r/ holds customer reports behind unguessable tokens. They are already noindex at the
    // page level; this keeps crawlers from requesting them at all.
    `User-agent: *\nAllow: /\nDisallow: /dashboard\nDisallow: /api/\nDisallow: /r/\nSitemap: ${url}/sitemap.xml`,
    { headers: { 'Content-Type': 'text/plain' } }
  );
}
