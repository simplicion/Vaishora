import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" }, // location: "use my current location" when adding an address,
];

function envHost(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    return new URL(raw).host;
  } catch {
    return null;
  }
}

const serverActionOrigins = Array.from(
  new Set(
    [
      "vaishora.com",
      "www.vaishora.com",
      "admin.vaishora.com",
      "artist.vaishora.com",
      "*.vaishora.com",
      "vaishora.vercel.app",
      "localhost:3000",
      envHost(process.env.NEXT_PUBLIC_SITE_URL),
      envHost(process.env.NEXT_PUBLIC_ADMIN_URL),
      envHost(process.env.NEXT_PUBLIC_ARTIST_URL),
    ].filter((x): x is string => !!x),
  ),
);

const nextConfig: NextConfig = {
  // Allows a second, isolated dev/build output (e.g. NEXT_DIST_DIR=.next-alt) alongside another dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  // Artist portal uploads up to 10 (browser-compressed) photos per design in one server action.
  experimental: {
    serverActions: { bodySizeLimit: "40mb", allowedOrigins: serverActionOrigins },
    // Keep recently visited dynamic/account/dashboard pages warm in the Client Router Cache so
    // back/forward and tab switching stays instant instead of flashing loading states.
    staleTimes: { dynamic: 60, static: 300 },
  },
  partialPrefetching: true,
  // PGlite ships WASM + data files that must be loaded from node_modules at runtime.
  serverExternalPackages: ["@electric-sql/pglite"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Artists sign in from the website; the old portal login address keeps working for earlier emails
  // (the original query, e.g. ?applied=1, is carried over).
  async redirects() {
    return [{ source: "/artist-portal/login", destination: "/account?artist=1", permanent: false }];
  },
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    const noIndex = [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }];
    return [
      { source: "/:path*", headers: securityHeaders },
      // The raw Vercel origin (vaishora.vercel.app) is a duplicate of www.vaishora.com. Requests that
      // arrive through the Cloudflare edge carry x-vaishora-host; direct hits on *.vercel.app don't.
      {
        source: "/:path*",
        has: [{ type: "host", value: ".*\\.vercel\\.app" }],
        missing: [{ type: "header", key: "x-vaishora-host" }],
        headers: noIndex,
      },
      { source: "/admin/:path*", headers: noIndex },
      { source: "/artist-portal/:path*", headers: noIndex },
      { source: "/account/:path*", headers: noIndex },
      { source: "/book/:path*", headers: noIndex },
      { source: "/booking/:path*", headers: noIndex },
      { source: "/api/:path*", headers: noIndex },
      { source: "/brand/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/models/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/designs/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
      { source: "/services/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
    ];
  },
};

export default nextConfig;
