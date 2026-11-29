/** @type {import('next').NextConfig} */
const nextConfig = {
  // Do not advertise the framework in every response.
  poweredByHeader: false,
  experimental: {
    serverComponentsExternalPackages: ['bcryptjs'],
    // Required on Next 14 to run instrumentation.ts, which starts the
    // in-process scheduled-scan loop at server boot.
    instrumentationHook: true,
  },
  images: {
    unoptimized: true,
  },
  // Security headers
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // Middleware already sends DENY; the two used to disagree, so the config now
          // matches the stricter value instead of leaving two sources of truth.
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
