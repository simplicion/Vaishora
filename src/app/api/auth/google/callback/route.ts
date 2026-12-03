import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { artistPortalHref } from "@/lib/urls";
import { sharedCookieDomain } from "@/server/env";
import { getDb } from "@/server/db";
import { safeEqual } from "@/server/crypto";
import { AuthCommonError, completeVerifiedSignIn } from "@/server/auth-common";
import {
  exchangeGoogleCode,
  GOOGLE_OAUTH_COOKIE,
  GoogleAuthError,
  resolveRequestOrigin,
  sanitizeNextPath,
  verifyOAuthTxCookie,
} from "@/server/google-auth";

export async function GET(req: Request) {
  const origin = resolveRequestOrigin(req);
  const sp = new URL(req.url).searchParams;
  const code = sp.get("code");
  const state = sp.get("state");
  const oauthErr = sp.get("error");

  const jar = await cookies();
  const tx = verifyOAuthTxCookie(jar.get(GOOGLE_OAUTH_COOKIE)?.value);
  const domain = sharedCookieDomain();
  if (domain) jar.delete({ name: GOOGLE_OAUTH_COOKIE, path: "/", domain });
  else jar.delete(GOOGLE_OAUTH_COOKIE);

  const fallbackPath = tx?.artistMode ? "/account?artist=1" : "/account";
  const nextPath = sanitizeNextPath(tx?.next, fallbackPath);

  const failRedirect = (errCode: string, detail?: string) => {
    const u = new URL(nextPath, origin);
    u.searchParams.set("auth_error", errCode);
    if (detail) u.searchParams.set("auth_message", detail);
    return NextResponse.redirect(u, 302);
  };

  if (oauthErr) {
    return failRedirect(oauthErr === "access_denied" ? "cancelled" : "google_failed");
  }
  if (!tx || !code || !state || !safeEqual(tx.state, state)) {
    return failRedirect("session_expired");
  }

  try {
    const claims = await exchangeGoogleCode({
      code,
      redirectUri: tx.redirectUri,
      codeVerifier: tx.codeVerifier,
    });
    const db = await getDb();
    const res = await completeVerifiedSignIn(
      db,
      {
        provider: "google",
        sub: claims.sub,
        email: claims.email,
        emailVerified: true,
        name: claims.name,
        phone: null,
        phoneVerified: false,
        avatarUrl: claims.picture,
      },
      { as: tx.as, artistMode: tx.artistMode },
    );

    if (res.role === "artist") {
      return NextResponse.redirect(new URL(artistPortalHref(), origin), 302);
    }

    if (tx.artistMode) {
      const u = new URL("/account", origin);
      u.searchParams.set("artist", "1");
      if (res.artistCheck?.reason) u.searchParams.set("artist_error", res.artistCheck.reason);
      if (res.artistCheck?.email) u.searchParams.set("email", res.artistCheck.email);
      return NextResponse.redirect(u, 302);
    }

    return NextResponse.redirect(new URL(nextPath, origin), 302);
  } catch (e) {
    if (e instanceof GoogleAuthError || e instanceof AuthCommonError) {
      return failRedirect("google_failed", e.message);
    }
    console.error("[google callback]", e);
    return failRedirect("google_failed");
  }
}
