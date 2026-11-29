import "server-only";
import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, Queryable } from "./db";
import { COOKIE as ADMIN_SESSION_COOKIE } from "./auth";
import { hashPassword, randomToken, sha256 } from "./crypto";
import type { VerifiedIdentity } from "./one-eighty";

// Artists sign in with 180 Identity, matched to their application by verified email (and, after the
// first sign-in, by the bound 180 subject). They receive a dedicated artist session cookie (vsh_artist)
// so artist and admin/staff sessions never collide.

export type ArtistStatus = "pending" | "active" | "suspended" | "rejected";

export const ARTIST_COOKIE = "vsh_artist";
const ARTIST_SESSION_DAYS = 30;

export interface ArtistAccount {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  email: string | null;
  phone: string;
  status: ArtistStatus;
  rejection_reason: string | null;
  photo_url: string | null;
}

/** Why an identity did (not) match an artist application (shown to the person signing in). */
export type ArtistMatchReason = "bound" | "email" | "phone" | "no_contact" | "unverified" | "bound_elsewhere" | "not_found";

/** 180 phone claim -> the +91XXXXXXXXXX form artist applications are stored in (null if not an Indian mobile). */
export function normaliseIndianPhone(v: string | null): string | null {
  if (!v) return null;
  const d = v.replace(/[\s()-]/g, "");
  const ten = d.startsWith("+91") ? d.slice(3) : d.startsWith("91") && d.length === 12 ? d.slice(2) : d.replace(/^0/, "");
  return /^[6-9]\d{9}$/.test(ten) ? `+91${ten}` : null;
}

/**
 * Finds the artist an identity belongs to: the bound 180 subject first, then the application's email, then its
 * phone number (email/phone only when 180 does not mark them unverified). An application already bound to a
 * different 180 account is never taken over.
 */
export async function matchArtistForIdentity(q: Queryable, id: VerifiedIdentity): Promise<{ artistId: string | null; reason: ArtistMatchReason }> {
  const bySub = await q.query<{ id: string }>(`SELECT id FROM artists WHERE identity_sub = $1`, [id.sub]);
  if (bySub[0]) return { artistId: bySub[0].id, reason: "bound" };
  const phone = normaliseIndianPhone(id.phone);
  if (!id.email && !phone) return { artistId: null, reason: "no_contact" };
  let elsewhere = false;
  const tries: Array<["email" | "phone", string | null]> = [
    ["email", id.email?.trim().toLowerCase() ?? null],
    ["phone", phone],
  ];
  for (const [kind, value] of tries) {
    if (!value) continue;
    const rows = await q.query<{ id: string; identity_sub: string | null; status: string }>(
      kind === "email" ? `SELECT id, identity_sub, status FROM artists WHERE LOWER(TRIM(email)) = LOWER(TRIM($1))` : `SELECT id, identity_sub, status FROM artists WHERE phone = $1`,
      [value],
    );
    const a = rows[0];
    if (!a) continue;
    if (a.identity_sub && a.identity_sub !== id.sub) {
      elsewhere = true;
      continue;
    }
    return { artistId: a.id, reason: kind };
  }
  return { artistId: null, reason: elsewhere ? "bound_elsewhere" : "not_found" };
}

/** Finds the artist an identity belongs to (see matchArtistForIdentity). */
export async function findArtistForIdentity(q: Queryable, id: VerifiedIdentity) {
  return (await matchArtistForIdentity(q, id)).artistId;
}

export async function startArtistSessionCookie(userId: string) {
  const db = await getDb();
  const token = randomToken();
  const expires = new Date(Date.now() + ARTIST_SESSION_DAYS * 86400_000);
  await db.query(`INSERT INTO sessions(id, user_id, expires_at) VALUES ($1, $2, $3)`, [sha256(token), userId, expires.toISOString()]);
  await db.query(`DELETE FROM sessions WHERE expires_at < now()`);
  (await cookies()).set(ARTIST_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function logoutArtist() {
  const jar = await cookies();
  const token = jar.get(ARTIST_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.query(`DELETE FROM sessions WHERE id = $1`, [sha256(token)]);
  }
  jar.delete(ARTIST_COOKIE);
}

/**
 * Ensures the artist has a login user (role 'artist', no usable password: sign-in is through
 * 180 Identity) and starts an artist-specific session for it.
 */
export async function startArtistSession(artistId: string, identitySub: string | null) {
  const db = await getDb();
  const userId = await db.tx(async (q) => {
    const a = (await q.query<{ user_id: string | null; name: string; email: string | null }>(`SELECT user_id, name, email FROM artists WHERE id = $1 FOR UPDATE`, [artistId]))[0];
    if (!a) throw new Error("Artist not found");
    if (identitySub) await q.query(`UPDATE artists SET identity_sub = COALESCE(identity_sub, $2) WHERE id = $1`, [artistId, identitySub]);
    if (a.user_id) {
      await q.query(`UPDATE users SET active = true WHERE id = $1 AND role = 'artist'`, [a.user_id]);
      return a.user_id;
    }
    if (!a.email) throw new Error("Artist has no email");
    const existing = (await q.query<{ id: string; role: string }>(`SELECT id, role FROM users WHERE email = $1`, [a.email]))[0];
    if (existing && existing.role !== "artist") {
      const adminEmail = (process.env.ADMIN_EMAIL ?? "admin@vaishora.local").toLowerCase();
      if (a.email.toLowerCase() === adminEmail) {
        throw new Error("This email belongs to the system administrator account. Please use your personal or artist email.");
      }
      // User previously had a user/staff role; update role to artist so they can sign into the artist portal
      await q.query(`UPDATE users SET role = 'artist', active = true WHERE id = $1`, [existing.id]);
    }
    const uid =
      existing?.id ??
      (
        await q.query<{ id: string }>(`INSERT INTO users(email, name, password_hash, role) VALUES ($1, $2, $3, 'artist') RETURNING id`, [
          a.email,
          a.name,
          hashPassword(crypto.randomBytes(32).toString("base64url")), // unusable random password
        ])
      )[0].id;
    await q.query(`UPDATE artists SET user_id = $2 WHERE id = $1`, [artistId, uid]);
    return uid;
  });
  await startArtistSessionCookie(userId);
}

/** The signed-in artist, or null (memoised per request). Checks vsh_artist first, with vsh_session legacy fallback. */
export const currentArtist = cache(async (): Promise<ArtistAccount | null> => {
  const jar = await cookies();
  const token = jar.get(ARTIST_COOKIE)?.value ?? jar.get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const rows = await db.query<ArtistAccount>(
    `SELECT a.id, a.user_id, a.slug, a.name, a.email, a.phone, a.status, a.rejection_reason, a.photo_url
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     JOIN artists a ON a.user_id = u.id
     WHERE s.id = $1 AND s.expires_at > now() AND u.active AND u.role = 'artist'`,
    [sha256(token)],
  );
  return rows[0] ?? null;
});

/** For artist pages and actions. `active` additionally requires an approved, non-suspended artist. */
export async function requireArtist(opts: { active?: boolean } = {}): Promise<ArtistAccount> {
  const a = await currentArtist();
  if (!a) redirect("/account?artist=1");
  if (opts.active && a.status !== "active") redirect("/artist-portal");
  return a;
}

export class ArtistAccessError extends Error {}

/** For server actions: throws instead of redirecting, so the form shows a message. */
export async function artistForAction(opts: { active?: boolean } = {}): Promise<ArtistAccount> {
  const a = await currentArtist();
  if (!a) throw new ArtistAccessError("Your session has ended. Please sign in again.");
  if (opts.active && a.status !== "active") throw new ArtistAccessError("Your artist account is not active yet.");
  return a;
}

export function devLoginEnabled() {
  return process.env.NODE_ENV !== "production" && process.env.ALLOW_DEV_LOGIN === "1";
}
