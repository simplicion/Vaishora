import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { startArtistSessionCookie } from "@/server/artist-auth";
import { appSecret } from "@/server/env";
import { artistPortalHref, mainSiteHref } from "@/lib/urls";

function verifyHandoff(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expected = crypto.createHmac("sha256", appSecret()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { uid?: string; exp?: number };
    if (!parsed.uid || typeof parsed.exp !== "number" || parsed.exp < Date.now()) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("t") ?? "";
  const userId = verifyHandoff(token);
  if (!userId) {
    return NextResponse.redirect(mainSiteHref("/account?artist=1&handoff_failed=1"));
  }
  await startArtistSessionCookie(userId);
  return NextResponse.redirect(artistPortalHref("/artist-portal"));
}
