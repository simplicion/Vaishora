import "server-only";
import { adminPortalOrigin, artistPortalOrigin, normalizeOriginUrl } from "@/lib/urls";

const DEV_SECRET = "vaishora-dev-only-secret-change-me-0000000000";

export function appSecret(): string {
  const s = process.env.APP_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") throw new Error("APP_SECRET (32+ chars) must be set in production");
  return DEV_SECRET;
}

export function isLocalOrigin(origin: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

export function siteUrl(): string {
  const explicit =
    normalizeOriginUrl(process.env.NEXT_PUBLIC_SITE_URL) ??
    normalizeOriginUrl(process.env.SITE_URL) ??
    normalizeOriginUrl(process.env.APP_URL) ??
    normalizeOriginUrl(process.env.NEXT_PUBLIC_APP_URL);

  const platform =
    normalizeOriginUrl(process.env.VERCEL_PROJECT_PRODUCTION_URL) ??
    normalizeOriginUrl(process.env.VERCEL_BRANCH_URL) ??
    normalizeOriginUrl(process.env.VERCEL_URL);

  if (explicit && !(isLocalOrigin(explicit) && platform)) {
    return explicit;
  }
  return platform ?? explicit ?? "http://localhost:3000";
}

/**
 * Extracts the apex/registrable domain (e.g. `vaishora.com` from `www.vaishora.com`)
 * for custom domains, or `null` for localhost / IPs / `.vercel.app`.
 */
export function customApexDomain(): string | null {
  try {
    const hostname = new URL(siteUrl()).hostname.toLowerCase();
    if (!hostname || hostname === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(hostname)) return null;
    if (hostname.endsWith(".vercel.app") || hostname.endsWith(".localhost") || hostname.endsWith(".local")) return null;
    const parts = hostname.split(".").filter(Boolean);
    if (parts.length < 2) return null;
    return parts.slice(-2).join(".");
  } catch {
    return null;
  }
}

/**
 * Shared cookie domain (e.g. `.vaishora.com`) so auth sessions work across
 * `vaishora.com`, `www.vaishora.com`, `artist.vaishora.com`, and `admin.vaishora.com`.
 */
export function sharedCookieDomain(): string | undefined {
  if (process.env.NODE_ENV !== "production") return undefined;
  const apex = customApexDomain();
  if (!apex) return undefined;
  return `.${apex}`;
}

/** Returns all configured public origins (storefront, artist portal, admin portal). */
export function configuredPublicHosts(): string[] {
  const hosts = new Set<string>();
  for (const origin of [siteUrl(), artistPortalOrigin(), adminPortalOrigin()]) {
    if (!origin) continue;
    try {
      hosts.add(new URL(origin).host.toLowerCase());
    } catch {
      /* ignore invalid */
    }
  }
  return [...hosts];
}

export type PaymentProviderName = "razorpay" | "mock" | "none";

export function paymentProviderName(): PaymentProviderName {
  const raw = process.env.PAYMENT_PROVIDER;
  if (raw !== undefined && raw.trim() === "") return "none";
  const p = (raw ?? "razorpay").trim().toLowerCase();
  if (p === "razorpay") {
    return process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim() ? "razorpay" : "none";
  }
  // The mock gateway exists for local end-to-end testing only and can never run in production.
  if (p === "mock" && process.env.NODE_ENV !== "production") return "mock";
  return "none";
}
