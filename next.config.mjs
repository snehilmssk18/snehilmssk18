/* The heavy art in public/ (the crystal turntables, ~10 MB of frames each,
   and the socials stage plate) keeps fixed file names, so by default the
   browser re-checks every frame with the server on each visit: hundreds of
   round trips for files that almost never change. Cache them for a week and
   refresh in the background after that: repeat visits load them instantly,
   and a re-rendered crystal still reaches visitors within days. Hashed build
   output (/_next/static) is already cached for a year by Next. */
const ART_CACHE = 'public, max-age=604800, stale-while-revalidate=86400';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['three'],
  experimental: {
    optimizePackageImports: ['@react-three/drei'],
  },
  async headers() {
    return ['/crystals/:path*', '/stage/:path*'].map((source) => ({
      source,
      headers: [{ key: 'Cache-Control', value: ART_CACHE }],
    }));
  },
};

export default nextConfig;
