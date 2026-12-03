import "server-only";
import type { Db, Queryable } from "./db";
import { matchArtistForIdentity, startArtistSession, type ArtistMatchReason, type VerifiedIdentity } from "./artist-auth";
import { artistPortalHref } from "@/lib/urls";
import { getCustomer, startCustomerSession, type Customer } from "./customer-auth";

export class AuthCommonError extends Error {
  constructor(
    message: string,
    public status = 400,
    public field?: string,
    public code?: string,
  ) {
    super(message);
  }
}

export function maskContact(v: string | null, kind: "email" | "phone"): string | null {
  if (!v) return null;
  if (kind === "phone") return v.length > 4 ? `${"•".repeat(v.length - 4)}${v.slice(-4)}` : v;
  const [user, domain] = v.split("@");
  return domain ? `${user.slice(0, 2)}${"•".repeat(Math.max(1, user.length - 2))}@${domain}` : v;
}

/**
 * Finds or creates a customer row inside a transaction for an already-verified identity
 * (Google OAuth ID token or OTP-verified email).
 */
export async function resolveCustomerIdForIdentity(
  q: Queryable,
  id: VerifiedIdentity,
  opts: { passwordHash?: string | null; replacePassword?: boolean } = {},
): Promise<string> {
  const emailLower = id.email?.trim().toLowerCase() ?? null;
  const googleSub = id.provider === "google" && id.sub ? id.sub : null;
  const pass = opts.passwordHash ?? null;
  const replacePass = !!opts.replacePassword;

  if (googleSub) {
    const existing = await q.query<{ id: string }>(`SELECT id FROM customers WHERE google_sub = $1`, [googleSub]);
    if (existing[0]) {
      await q.query(
        `UPDATE customers
         SET email = COALESCE(email, $2),
             email_verified_at = COALESCE(email_verified_at, now()),
             name = CASE WHEN name = '' THEN COALESCE(NULLIF($3, ''), name) ELSE name END,
             avatar_url = COALESCE($4, avatar_url),
             password_hash = CASE WHEN $5 THEN COALESCE($6, password_hash) ELSE COALESCE(password_hash, $6) END,
             updated_at = now()
         WHERE id = $1`,
        [existing[0].id, emailLower, id.name ?? "", id.avatarUrl ?? null, replacePass, pass],
      );
      return existing[0].id;
    }
  }

  if (emailLower && id.emailVerified) {
    const byEmail = await q.query<{ id: string; google_sub: string | null }>(
      `SELECT id, google_sub
       FROM customers
       WHERE lower(email) = $1
       ORDER BY (google_sub IS NOT NULL OR email_verified_at IS NOT NULL OR password_hash IS NOT NULL OR identity_sub IS NOT NULL) DESC,
                (profile_completed_at IS NOT NULL) DESC,
                last_login_at DESC NULLS LAST,
                created_at DESC
       LIMIT 1`,
      [emailLower],
    );
    if (byEmail[0]) {
      if (googleSub && byEmail[0].google_sub && byEmail[0].google_sub !== googleSub) {
        throw new AuthCommonError("This email is already linked to a different Google account.", 409, "email");
      }
      await q.query(
        `UPDATE customers
         SET google_sub = COALESCE(google_sub, $2),
             email = $3,
             email_verified_at = COALESCE(email_verified_at, now()),
             name = CASE WHEN name = '' THEN COALESCE(NULLIF($4, ''), name) ELSE name END,
             avatar_url = COALESCE($5, avatar_url),
             password_hash = CASE WHEN $6 THEN COALESCE($7, password_hash) ELSE COALESCE(password_hash, $7) END,
             updated_at = now()
         WHERE id = $1`,
        [byEmail[0].id, googleSub, emailLower, id.name ?? "", id.avatarUrl ?? null, replacePass, pass],
      );
      return byEmail[0].id;
    }
  }

  const phone = id.phone && /^\+91[6-9]\d{9}$/.test(id.phone) ? id.phone : null;
  const phoneTaken = phone ? (await q.query(`SELECT 1 FROM customers WHERE phone = $1`, [phone])).length > 0 : false;
  const r = await q.query<{ id: string }>(
    `INSERT INTO customers(google_sub, name, email, phone, password_hash, email_verified_at, avatar_url)
     VALUES ($1, $2, $3, $4, $5, CASE WHEN $6 THEN now() END, $7)
     RETURNING id`,
    [googleSub, id.name?.trim() || "", emailLower, phoneTaken ? null : phone, pass, !!id.emailVerified, id.avatarUrl ?? null],
  );
  return r[0].id;
}

export type CompleteSignInResult =
  | { role: "artist"; redirect: string; artistId: string }
  | {
      role: "customer";
      customer: Customer | null;
      artistCheck?: { reason: ArtistMatchReason; email: string | null; phone: string | null };
    };

/**
 * Completes sign-in for a verified identity (Google OAuth or Email OTP):
 * always starts a customer session so regular site usage & profile stay intact, and also starts an
 * artist session if an artist profile matches. Only routes straight to Artist Portal when `artistMode` is true.
 */
export async function completeVerifiedSignIn(
  db: Db,
  id: VerifiedIdentity,
  opts: { as?: "auto" | "customer"; artistMode?: boolean; passwordHash?: string | null; replacePassword?: boolean } = {},
): Promise<CompleteSignInResult> {
  const customerId = await db.tx((q) =>
    resolveCustomerIdForIdentity(q, id, { passwordHash: opts.passwordHash, replacePassword: opts.replacePassword }),
  );
  await startCustomerSession(customerId, db);

  const match = opts.as === "customer" ? null : await matchArtistForIdentity(db, id);
  if (match?.artistId) {
    await startArtistSession(match.artistId, {
      googleSub: id.provider === "google" ? id.sub : null,
      emailVerified: id.emailVerified,
      passwordHash: opts.passwordHash ?? null,
    });
    if (opts.artistMode) {
      return { role: "artist", redirect: artistPortalHref(), artistId: match.artistId };
    }
  }

  const artistCheck =
    opts.artistMode && match
      ? { reason: match.reason, email: maskContact(id.email, "email"), phone: maskContact(id.phone, "phone") }
      : undefined;
  return { role: "customer", customer: await getCustomer(customerId, db), artistCheck };
}
