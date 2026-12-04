import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { currentArtist } from "@/server/artist-auth";
import { appSecret } from "@/server/env";
import { artistPortalHref, mainSiteHref } from "@/lib/urls";

function signHandoff(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + 120_000 }),
    "utf8",
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", appSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

/**
 * Transfers an authenticated artist session from the main site to the artist portal origin
 * via a short-lived HMAC-signed handoff token so cross-subdomain navigation never loops.
 */
export async function GET() {
  const artist = await currentArtist();
  if (!artist) {
    return NextResponse.redirect(mainSiteHref("/account?artist=1&handoff_failed=1"));
  }
  const token = signHandoff(artist.user_id);
  const dest = `${artistPortalHref("/api/artist-portal/accept")}?t=${encodeURIComponent(token)}`;
  return NextResponse.redirect(dest);
}
