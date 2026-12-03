/**
 * Environment-driven public URL helpers for the storefront, artist portal, and admin portal.
 * All production domains come from `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_ARTIST_URL`, and
 * `NEXT_PUBLIC_ADMIN_URL` (never hardcoded).
 */

export function normalizeOriginUrl(raw: string | undefined): string | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    return new URL(withProto).origin;
  } catch {
    return null;
  }
}

function joinOriginPath(origin: string | null, path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return origin ? `${origin}${normalizedPath}` : normalizedPath;
}

export function publicSiteOrigin(): string | null {
  return normalizeOriginUrl(process.env.NEXT_PUBLIC_SITE_URL);
}

export function artistPortalOrigin(): string | null {
  return normalizeOriginUrl(process.env.NEXT_PUBLIC_ARTIST_URL);
}

export function adminPortalOrigin(): string | null {
  return normalizeOriginUrl(process.env.NEXT_PUBLIC_ADMIN_URL);
}

/** Link to a main storefront path (uses `NEXT_PUBLIC_SITE_URL` when configured). */
export function mainSiteHref(path = "/"): string {
  return joinOriginPath(publicSiteOrigin(), path);
}

/** Link to the artist portal (uses `NEXT_PUBLIC_ARTIST_URL` when configured). */
export function artistPortalHref(path = "/artist-portal"): string {
  return joinOriginPath(artistPortalOrigin(), path);
}

/** Link to the admin portal (uses `NEXT_PUBLIC_ADMIN_URL` when configured). */
export function adminPortalHref(path = "/admin"): string {
  return joinOriginPath(adminPortalOrigin(), path);
}
