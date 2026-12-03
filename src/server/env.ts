import "server-only";

const DEV_SECRET = "vaishora-dev-only-secret-change-me-0000000000";

export function appSecret(): string {
  const s = process.env.APP_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") throw new Error("APP_SECRET (32+ chars) must be set in production");
  return DEV_SECRET;
}

function normalizeOrigin(raw: string | undefined): string | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    return new URL(withProto).origin;
  } catch {
    return null;
  }
}

export function isLocalOrigin(origin: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

export function siteUrl(): string {
  const explicit =
    normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL) ??
    normalizeOrigin(process.env.SITE_URL) ??
    normalizeOrigin(process.env.APP_URL) ??
    normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL);

  const platform =
    normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL) ??
    normalizeOrigin(process.env.VERCEL_BRANCH_URL) ??
    normalizeOrigin(process.env.VERCEL_URL);

  if (explicit && !(isLocalOrigin(explicit) && platform)) {
    return explicit;
  }
  return platform ?? explicit ?? "http://localhost:3000";
}

export type PaymentProviderName = "razorpay" | "mock" | "180pay" | "none";

export function paymentProviderName(): PaymentProviderName {
  const p = process.env.PAYMENT_PROVIDER ?? "180pay";
  if (p === "180pay") return process.env.ONE_EIGHTY_CLIENT_ID || process.env.NEXT_PUBLIC_CORE_CLIENT_ID ? "180pay" : "none";
  if (p === "razorpay") return process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET ? "razorpay" : "none";
  // The mock gateway exists for local end-to-end testing only and can never run in production.
  if (p === "mock" && process.env.NODE_ENV !== "production") return "mock";
  return process.env.ONE_EIGHTY_CLIENT_ID || process.env.NEXT_PUBLIC_CORE_CLIENT_ID ? "180pay" : "none";
}
