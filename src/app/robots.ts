import type { MetadataRoute } from "next";
import { siteUrl } from "@/server/env";

const PUBLIC_ALLOW = ["/"];
const PRIVATE_DISALLOW = ["/admin", "/artist-portal", "/api/", "/account", "/booking", "/book/", "/oauth/", "/review/"];

// Public pages are crawlable by search and AI discovery engines; private portals, checkout, and APIs are not.
// robots.txt only steers crawling: private pages are protected by auth, and also send noindex headers.
// AI policy: search/answer crawlers (which cite and link the site) are explicitly welcome. Training-only
// crawlers (GPTBot, ClaudeBot, Google-Extended, CCBot) fall under "*" and are allowed too; to opt out of
// model training, add a group for them with `disallow: "/"` — it does not affect Google/Bing ranking.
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
        userAgent: ["Googlebot", "Googlebot-Image", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Applebot", "DuckDuckBot"],
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
