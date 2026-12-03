import { NextResponse } from "next/server";
import {
  GOOGLE_OAUTH_COOKIE,
  GoogleAuthError,
  resolveRequestOrigin,
  sanitizeNextPath,
  startGoogleAuthTransaction,
} from "@/server/google-auth";
import { sharedCookieDomain } from "@/server/env";
import { limit } from "@/server/http";

export async function GET(req: Request) {
  const limited = limit(req, "auth-google-start", 40, 10 * 60_000);
  if (limited) return limited;

  const sp = new URL(req.url).searchParams;
  const artistMode = sp.get("artist") === "1";
  const as = sp.get("as") === "customer" ? "customer" : "auto";
  const fallback = artistMode ? "/account?artist=1" : "/account";
  const next = sanitizeNextPath(sp.get("next"), fallback);

  try {
    const { authUrl, cookieValue } = startGoogleAuthTransaction(req, { next, as, artistMode });
    const res = NextResponse.redirect(authUrl, 302);
    const domain = sharedCookieDomain();
    res.cookies.set(GOOGLE_OAUTH_COOKIE, cookieValue, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 600,
      ...(domain ? { domain } : {}),
    });
    return res;
  } catch (e) {
    const origin = resolveRequestOrigin(req);
    const target = new URL(next, origin);
    target.searchParams.set("auth_error", e instanceof GoogleAuthError ? "unavailable" : "google_failed");
    return NextResponse.redirect(target, 302);
  }
}
