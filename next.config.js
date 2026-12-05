/** @type {import('next').NextConfig} */
const nextConfig = {
  // Do not advertise the framework in every response.
  poweredByHeader: false,
  // Moved out of `experimental` in Next 15: native modules like bcryptjs must not be
  // bundled for the server runtime.
  serverExternalPackages: ['bcryptjs'],
  // Turbopack otherwise walks upward and finds a lockfile outside the repository, which
  // makes it warn and can change module resolution. Pin it to this project.
  turbopack: { root: __dirname },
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
