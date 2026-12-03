/**
 * Cloudflare Worker edge proxy for VAISHORA.
 *
 * Routes storefront (`vaishora.com`, `www.vaishora.com`), artist portal (`artist.vaishora.com`),
 * and admin portal (`admin.vaishora.com`) traffic through Cloudflare's edge while keeping
 * Next.js SSR, Server Actions, API routes, and Postgres on Vercel.
 */

const PORTAL_ROOT_REDIRECTS: Record<string, string> = {
  "admin.vaishora.com": "/admin",
  "artist.vaishora.com": "/artist-portal",
};

/** The one public host search engines should index (matches NEXT_PUBLIC_SITE_URL / canonical tags). */
const CANONICAL_HOST = "www.vaishora.com";
/** Hosts that only redirect to the canonical host (duplicate copies of the storefront otherwise). */
const ALIAS_HOSTS = new Set(["vaishora.com"]);

const PORTAL_ROBOTS = "User-agent: *\nDisallow: /\n";

function rewriteLocation(location: string, originUrl: string, publicOrigin: string): string {
  if (location.startsWith(originUrl)) {
    return publicOrigin + location.slice(originUrl.length);
  }
  return location;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const incomingUrl = new URL(request.url);
    const host = incomingUrl.hostname.toLowerCase();

    if (incomingUrl.pathname === "/_edge/health") {
      return Response.json({
        ok: true,
        edge: "cloudflare-worker",
        host,
        origin: env.ORIGIN_URL,
      });
    }

    // One indexable origin: http -> https and apex -> www with a permanent redirect, so links and
    // ranking signals consolidate on https://www.vaishora.com instead of splitting across copies.
    const isPublicHost = host === CANONICAL_HOST || ALIAS_HOSTS.has(host);
    if (isPublicHost && (incomingUrl.protocol === "http:" || host !== CANONICAL_HOST)) {
      const target = new URL(incomingUrl.pathname + incomingUrl.search, `https://${CANONICAL_HOST}`);
      const safe = request.method === "GET" || request.method === "HEAD";
      return Response.redirect(target.toString(), safe ? 301 : 308);
    }

    const portal = host in PORTAL_ROOT_REDIRECTS;
    // Portals are private apps: keep every copy of the storefront they can render out of search.
    if (portal && incomingUrl.pathname === "/robots.txt") {
      return new Response(PORTAL_ROBOTS, { headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" } });
    }
    if (portal && incomingUrl.protocol === "http:") {
      const safe = request.method === "GET" || request.method === "HEAD";
      return Response.redirect(new URL(incomingUrl.pathname + incomingUrl.search, `https://${host}`).toString(), safe ? 301 : 308);
    }

    const portalPath = PORTAL_ROOT_REDIRECTS[host];
    if (portalPath && (incomingUrl.pathname === "/" || incomingUrl.pathname === "")) {
      return Response.redirect(new URL(portalPath, incomingUrl.origin).toString(), 307);
    }

    const originBase = new URL(env.ORIGIN_URL);
    const targetUrl = new URL(incomingUrl.pathname + incomingUrl.search, originBase);

    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.set("x-vaishora-host", incomingUrl.host);
    headers.set("x-vaishora-proto", incomingUrl.protocol.replace(":", "") || "https");
    headers.set("x-forwarded-host", incomingUrl.host);
    headers.set("x-forwarded-proto", incomingUrl.protocol.replace(":", "") || "https");
    headers.set("x-vaishora-edge", "cloudflare-worker");

    const hasBody = request.method !== "GET" && request.method !== "HEAD";

    try {
      const originResponse = await fetch(targetUrl.toString(), {
        method: request.method,
        headers,
        body: hasBody ? request.body : undefined,
        redirect: "manual",
      });

      const responseHeaders = new Headers(originResponse.headers);
      const location = responseHeaders.get("location");
      if (location) {
        responseHeaders.set(
          "location",
          rewriteLocation(location, originBase.origin, incomingUrl.origin),
        );
      }
      if (portal) responseHeaders.set("x-robots-tag", "noindex, nofollow, noarchive");

      return new Response(originResponse.body, {
        status: originResponse.status,
        statusText: originResponse.statusText,
        headers: responseHeaders,
      });
    } catch (err) {
      console.error(
        JSON.stringify({
          event: "origin_fetch_error",
          host,
          path: incomingUrl.pathname,
          method: request.method,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
      return Response.json(
        { error: "Upstream origin unavailable" },
        { status: 502 },
      );
    }
  },
} satisfies ExportedHandler<Env>;
