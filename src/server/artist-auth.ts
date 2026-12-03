import "server-only";
import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, Queryable } from "./db";
import { COOKIE as ADMIN_SESSION_COOKIE } from "./auth";
import { hashPassword, randomToken, sha256 } from "./crypto";
import { sharedCookieDomain } from "./env";
import { mainSiteHref } from "@/lib/urls";

// Artists sign in with Google OAuth or verified Email Auth, matched to their application by verified
// email (and, after the first Google sign-in, by the bound Google subject). They receive a dedicated
// artist session cookie (vsh_artist) so artist and admin/staff sessions never collide.

export interface VerifiedIdentity {
  provider?: "google" | "email";
  sub: string;
  email: string | null;
  name: string | null;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  avatarUrl?: string | null;
}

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
  is_published: boolean;
}

/** Why an identity did (not) match an artist application (shown to the person signing in). */
export type ArtistMatchReason = "bound" | "email" | "phone" | "no_contact" | "unverified" | "bound_elsewhere" | "not_found";

/** Normalises Indian phone claims -> +91XXXXXXXXXX form artist applications are stored in (null if invalid). */
export function normaliseIndianPhone(v: string | null): string | null {
  if (!v) return null;
  const d = v.replace(/[\s()-]/g, "");
  const ten = d.startsWith("+91") ? d.slice(3) : d.startsWith("91") && d.length === 12 ? d.slice(2) : d.replace(/^0/, "");
  return /^[6-9]\d{9}$/.test(ten) ? `+91${ten}` : null;
}

/**
 * Finds the artist an identity belongs to: bound Google/identity subject first, then application
 * email, then application phone number. An application already bound to a different Google account
 * is never taken over.
 */
export async function matchArtistForIdentity(q: Queryable, id: VerifiedIdentity): Promise<{ artistId: string | null; reason: ArtistMatchReason }> {
  if (id.sub) {
    const bySub = await q.query<{ id: string }>(
      `SELECT id FROM artists WHERE google_sub = $1 OR identity_sub = $1`,
      [id.sub],
    );
    if (bySub[0]) return { artistId: bySub[0].id, reason: "bound" };
  }
  const phone = normaliseIndianPhone(id.phone);
  if (!id.email && !phone) return { artistId: null, reason: "no_contact" };
  let elsewhere = false;
  const tries: Array<["email" | "phone", string | null]> = [
    ["email", id.email?.trim().toLowerCase() ?? null],
    ["phone", phone],
  ];
  for (const [kind, value] of tries) {
    if (!value) continue;
    const rows = await q.query<{ id: string; google_sub: string | null; identity_sub: string | null; status: string }>(
      kind === "email"
        ? `SELECT id, google_sub, identity_sub, status FROM artists WHERE LOWER(TRIM(email)) = LOWER(TRIM($1))`
        : `SELECT id, google_sub, identity_sub, status FROM artists WHERE phone = $1`,
      [value],
    );
    const a = rows[0];
    if (!a) continue;
    if (a.google_sub && a.google_sub !== id.sub && id.provider !== "email") {
      elsewhere = true;
      continue;
    }
    if (a.identity_sub && a.identity_sub !== id.sub && id.provider !== "email") {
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
  const domain = sharedCookieDomain();
  (await cookies()).set(ARTIST_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
    ...(domain ? { domain } : {}),
  });
}

export async function logoutArtist() {
  const jar = await cookies();
  const token = jar.get(ARTIST_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.query(`DELETE FROM sessions WHERE id = $1`, [sha256(token)]);
  }
  const domain = sharedCookieDomain();
  if (domain) jar.delete({ name: ARTIST_COOKIE, path: "/", domain });
  else jar.delete(ARTIST_COOKIE);
}

async function ensureArtistUser(
  q: Queryable,
  artistId: string,
  opts: { googleSub?: string | null; emailVerified?: boolean; passwordHash?: string | null } = {},
): Promise<string> {
  const a = (await q.query<{ user_id: string | null; name: string; email: string | null }>(`SELECT user_id, name, email FROM artists WHERE id = $1 FOR UPDATE`, [artistId]))[0];
  if (!a) throw new Error("Artist not found");
  if (opts.googleSub || opts.emailVerified) {
    await q.query(
      `UPDATE artists
       SET google_sub = COALESCE(google_sub, $2),
           email_verified_at = CASE WHEN $3 THEN COALESCE(email_verified_at, now()) ELSE email_verified_at END,
           updated_at = now()
       WHERE id = $1`,
      [artistId, opts.googleSub ?? null, !!opts.emailVerified],
    );
  }
  if (a.user_id) {
    await q.query(
      `UPDATE users
       SET active = true,
           password_hash = COALESCE($2, password_hash)
       WHERE id = $1 AND role = 'artist'`,
      [a.user_id, opts.passwordHash ?? null],
    );
    return a.user_id;
  }
  if (!a.email) throw new Error("Artist has no email");
  const emailLower = a.email.trim().toLowerCase();
  const existing = (await q.query<{ id: string; role: string }>(`SELECT id, role FROM users WHERE email = $1`, [emailLower]))[0];
  if (existing && existing.role !== "artist") {
    const adminEmail = (process.env.ADMIN_EMAIL ?? "admin@vaishora.local").toLowerCase();
    if (emailLower === adminEmail) {
      throw new Error("This email belongs to the system administrator account. Please use your personal or artist email.");
    }
    await q.query(
      `UPDATE users SET role = 'artist', active = true, password_hash = COALESCE($2, password_hash) WHERE id = $1`,
      [existing.id, opts.passwordHash ?? null],
    );
  } else if (existing && opts.passwordHash) {
    await q.query(`UPDATE users SET active = true, password_hash = $2 WHERE id = $1`, [existing.id, opts.passwordHash]);
  }
  const uid =
    existing?.id ??
    (
      await q.query<{ id: string }>(`INSERT INTO users(email, name, password_hash, role) VALUES ($1, $2, $3, 'artist') RETURNING id`, [
        emailLower,
        a.name,
        opts.passwordHash ?? hashPassword(crypto.randomBytes(32).toString("base64url")),
      ])
    )[0].id;
  await q.query(`UPDATE artists SET user_id = $2 WHERE id = $1`, [artistId, uid]);
  return uid;
}

/**
 * Ensures the artist has a login user (role 'artist') and starts an artist-specific session for it.
 */
export async function startArtistSession(
  artistId: string,
  subOrOpts: string | null | { googleSub?: string | null; emailVerified?: boolean; passwordHash?: string | null } = null,
) {
  const opts =
    typeof subOrOpts === "string" || subOrOpts === null
      ? { googleSub: subOrOpts, emailVerified: true, passwordHash: null as string | null }
      : { googleSub: subOrOpts.googleSub ?? null, emailVerified: subOrOpts.emailVerified ?? true, passwordHash: subOrOpts.passwordHash ?? null };

  const db = await getDb();
  const userId = await db.tx((q) => ensureArtistUser(q, artistId, opts));
  await startArtistSessionCookie(userId);
}

/**
 * Resolves an artist profile belonging to a verified customer account (matched via google_sub or
 * verified email), provisioning the linked artist login user row if missing.
 */
export async function findArtistForCustomer(
  q: Queryable,
  cust: { email: string | null; google_sub?: string | null; email_verified_at?: string | null },
): Promise<ArtistAccount | null> {
  const sub = cust.google_sub?.trim() || null;
  const emailLower = cust.email?.trim().toLowerCase() || null;
  if (!sub && !(emailLower && cust.email_verified_at)) return null;

  type Row = Omit<ArtistAccount, "user_id"> & {
    user_id: string | null;
    google_sub: string | null;
    active: boolean | null;
  };

  let row: Row | undefined;
  if (sub) {
    row = (
      await q.query<Row>(
        `SELECT a.id, a.user_id, a.slug, a.name, a.email, a.phone, a.status, a.rejection_reason, a.photo_url, a.is_published, a.google_sub, u.active
         FROM artists a
         LEFT JOIN users u ON u.id = a.user_id
         WHERE a.google_sub = $1
         LIMIT 1`,
        [sub],
      )
    )[0];
  }
  if (!row && emailLower) {
    row = (
      await q.query<Row>(
        `SELECT a.id, a.user_id, a.slug, a.name, a.email, a.phone, a.status, a.rejection_reason, a.photo_url, a.is_published, a.google_sub, u.active
         FROM artists a
         LEFT JOIN users u ON u.id = a.user_id
         WHERE LOWER(TRIM(a.email)) = $1
         LIMIT 1`,
        [emailLower],
      )
    )[0];
  }
  if (!row || row.active === false) return null;
  if (row.google_sub && sub && row.google_sub !== sub) return null;

  const userId =
    row.user_id ??
    (await ensureArtistUser(q, row.id, {
      googleSub: sub,
      emailVerified: !!cust.email_verified_at || !!sub,
    }));

  return {
    id: row.id,
    user_id: userId,
    slug: row.slug,
    name: row.name,
    email: row.email,
    phone: row.phone,
    status: row.status,
    rejection_reason: row.rejection_reason,
    photo_url: row.photo_url,
    is_published: row.is_published,
  };
}

/** The signed-in artist, or null (memoised per request). Checks vsh_artist/vsh_session, then verified customer account. */
export const currentArtist = cache(async (): Promise<ArtistAccount | null> => {
  const jar = await cookies();
  const db = await getDb();
  const token = jar.get(ARTIST_COOKIE)?.value ?? jar.get(ADMIN_SESSION_COOKIE)?.value;
  if (token) {
    const rows = await db.query<ArtistAccount>(
      `SELECT a.id, a.user_id, a.slug, a.name, a.email, a.phone, a.status, a.rejection_reason, a.photo_url, a.is_published
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN artists a ON a.user_id = u.id
       WHERE s.id = $1 AND s.expires_at > now() AND u.active AND u.role = 'artist'`,
      [sha256(token)],
    );
    if (rows[0]) return rows[0];
  }

  const custToken = jar.get("vsh_customer")?.value;
  if (!custToken) return null;
  // Session + artist match in ONE round trip (was up to three sequential queries on every portal
  // request). Same rules as findArtistForCustomer: Google account match first, then the customer's
  // email when it is verified (or the customer signed in with Google).
  const row = (
    await db.query<
      ArtistAccount & {
        cust_email: string | null;
        cust_google_sub: string | null;
        email_verified_at: string | null;
        artist_google_sub: string | null;
        user_active: boolean | null;
        matched: boolean;
      }
    >(
      `SELECT c.email AS cust_email, NULLIF(TRIM(c.google_sub), '') AS cust_google_sub, c.email_verified_at,
              m.id IS NOT NULL AS matched, m.id, m.user_id, m.slug, m.name, m.email, m.phone, m.status,
              m.rejection_reason, m.photo_url, m.is_published, m.artist_google_sub, m.user_active
       FROM customer_sessions cs
       JOIN customers c ON c.id = cs.customer_id
       LEFT JOIN LATERAL (
         SELECT a.id, a.user_id, a.slug, a.name, a.email, a.phone, a.status, a.rejection_reason, a.photo_url,
                a.is_published, a.google_sub AS artist_google_sub, u.active AS user_active,
                (NULLIF(TRIM(c.google_sub), '') IS NOT NULL AND a.google_sub = TRIM(c.google_sub)) AS by_sub
         FROM artists a
         LEFT JOIN users u ON u.id = a.user_id
         WHERE (NULLIF(TRIM(c.google_sub), '') IS NOT NULL AND a.google_sub = TRIM(c.google_sub))
            OR (NULLIF(LOWER(TRIM(c.email)), '') IS NOT NULL
                AND LOWER(TRIM(a.email)) = LOWER(TRIM(c.email))
                AND (c.email_verified_at IS NOT NULL OR NULLIF(TRIM(c.google_sub), '') IS NOT NULL))
         ORDER BY by_sub DESC
         LIMIT 1
       ) m ON true
       WHERE cs.id = $1 AND cs.expires_at > now()`,
      [sha256(custToken)],
    )
  )[0];
  if (!row || !row.matched || row.user_active === false) return null;
  if (row.artist_google_sub && row.cust_google_sub && row.artist_google_sub !== row.cust_google_sub) return null;
  // Rare first-login path: the artist has no login user yet; provision it (extra queries, once).
  if (!row.user_id) return findArtistForCustomer(db, { email: row.cust_email, google_sub: row.cust_google_sub, email_verified_at: row.email_verified_at });
  return {
    id: row.id,
    user_id: row.user_id,
    slug: row.slug,
    name: row.name,
    email: row.email,
    phone: row.phone,
    status: row.status,
    rejection_reason: row.rejection_reason,
    photo_url: row.photo_url,
    is_published: row.is_published,
  };
});

/** For artist pages and actions. `active` additionally requires an approved, non-suspended artist. */
export async function requireArtist(opts: { active?: boolean } = {}): Promise<ArtistAccount> {
  const a = await currentArtist();
  if (!a) redirect(mainSiteHref("/account?artist=1"));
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
