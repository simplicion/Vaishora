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
