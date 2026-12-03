import type { MetadataRoute } from "next";
import { siteUrl } from "@/server/env";

const PUBLIC_ALLOW = ["/", "/designs/", "/artists/", "/hyderabad/", "/uploads/", "/tryon/", "/designs/photo/"];
const PRIVATE_DISALLOW = ["/admin", "/artist-portal", "/api/", "/account", "/booking", "/book/", "/oauth/", "/review/"];

// Public pages are crawlable by search and AI discovery engines; private portals, checkout, and APIs are not.
export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
      {
        userAgent: ["Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot"],
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
