import "server-only";
import crypto from "node:crypto";
import type { Db } from "./db";
import { hashPassword, hmacSha256Hex, safeEqual, verifyPassword } from "./crypto";
import { sendEmail } from "./email";
import { appSecret } from "./env";
import { maskContact } from "./auth-common";

export type ChallengePurpose = "signup" | "signin" | "reset";

export class EmailAuthError extends Error {
  constructor(
    message: string,
    public status = 400,
    public field?: string,
    public code?: string,
  ) {
    super(message);
  }
}

export function hashOtpCode(email: string, purpose: ChallengePurpose, code: string): string {
  return hmacSha256Hex(appSecret(), `${purpose}:${email.trim().toLowerCase()}:${code.trim()}`);
}

async function ensureNotStaffEmail(db: Db, emailLower: string) {
  const adminEmail = (process.env.ADMIN_EMAIL ?? "admin@vaishora.local").toLowerCase();
  if (emailLower === adminEmail) {
    throw new EmailAuthError("Administrator accounts must sign in on /admin/login.", 403, "email");
  }
  const staff = await db.query<{ role: string }>(
    `SELECT role FROM users WHERE email = $1 AND role IN ('admin', 'staff') LIMIT 1`,
    [emailLower],
  );
  if (staff.length > 0) {
    throw new EmailAuthError("Staff accounts must sign in on /admin/login.", 403, "email");
  }
}

async function checkResendCooldown(db: Db, emailLower: string, purpose: ChallengePurpose) {
  if (process.env.VITEST) return;
  const recent = await db.query<{ id: string }>(
    `SELECT id FROM auth_challenges
     WHERE email = $1 AND purpose = $2 AND consumed_at IS NULL AND created_at > now() - interval '15 seconds'
     LIMIT 1`,
    [emailLower, purpose],
  );
  if (recent.length > 0) {
    throw new EmailAuthError("A verification code was just sent. Please wait 15 seconds before requesting another.", 429);
  }
}

async function deliverOtpEmail(
  emailLower: string,
  purpose: ChallengePurpose,
  code: string,
  name?: string,
) {
  const first = name?.trim().split(/\s+/)[0];
  const copy = {
    signup: {
      subject: `${code} is your VAISHORA verification code`,
      heading: first ? `Welcome to VAISHORA, ${first}` : "Confirm your email address",
      paragraphs: [
        "Enter the 6-digit code below to verify your email address and finish creating your VAISHORA account.",
        "This code expires in 15 minutes. If you did not request this, you can safely ignore this email.",
      ],
    },
    signin: {
      subject: `${code} is your VAISHORA sign-in code`,
      heading: "Sign in to VAISHORA",
      paragraphs: [
        "Use the 6-digit code below to sign in securely to your VAISHORA account or artist portal.",
        "This code expires in 15 minutes. Never share this code with anyone.",
      ],
    },
    reset: {
      subject: `${code} — Reset your VAISHORA password`,
      heading: "Set a new password",
      paragraphs: [
        "Enter the 6-digit code below on VAISHORA to set a new password for your account.",
        "This code expires in 15 minutes. If you did not request a password change, you can ignore this email.",
      ],
    },
  }[purpose];

  const status = await sendEmail({
    to: emailLower,
    template: `auth_${purpose}_otp`,
    subject: copy.subject,
    heading: copy.heading,
    paragraphs: copy.paragraphs,
    otpCode: code,
    footer: "VAISHORA · Handcrafted mehendi artistry in Hyderabad.",
  });

  if (status === "failed") {
    throw new EmailAuthError("We could not deliver the verification email right now. Please try again or use Google sign-in.", 502);
  }
  if (status === "skipped") {
    if (process.env.NODE_ENV === "production") {
      throw new EmailAuthError("Email verification is unavailable right now. Please sign in with Google.", 503);
    }
    if (!process.env.VITEST) {
      console.info(`[auth-dev] ${purpose} OTP for ${emailLower}: ${code}`);
    }
  }
}

/**
 * Starts Email + Password signup: validates inputs, stores hashed password + OTP hash in `auth_challenges`,
 * and emails the 6-digit verification code. No customer row is created until the OTP is verified.
 */
export async function startEmailSignupChallenge(
  db: Db,
  input: { name: string; email: string; password: string },
) {
  const emailLower = input.email.trim().toLowerCase();
  const name = input.name.trim();
  await ensureNotStaffEmail(db, emailLower);

  const existingCustomer = await db.query<{ id: string }>(
    `SELECT id FROM customers
     WHERE lower(email) = $1 AND (google_sub IS NOT NULL OR password_hash IS NOT NULL OR email_verified_at IS NOT NULL)
     LIMIT 1`,
    [emailLower],
  );
  if (existingCustomer.length > 0) {
    throw new EmailAuthError("An account with this email already exists. Please sign in instead.", 409, "email", "account_exists");
  }

  const existingArtist = await db.query<{ id: string; google_sub: string | null; email_verified_at: string | null }>(
    `SELECT id, google_sub, email_verified_at FROM artists WHERE LOWER(TRIM(email)) = $1 LIMIT 1`,
    [emailLower],
  );
  if (existingArtist[0] && (existingArtist[0].google_sub || existingArtist[0].email_verified_at)) {
    throw new EmailAuthError("This artist email is already registered. Please sign in instead.", 409, "email", "account_exists");
  }

  await checkResendCooldown(db, emailLower, "signup");

  const code = String(crypto.randomInt(100_000, 1_000_000));
  const codeHash = hashOtpCode(emailLower, "signup", code);
  const passwordHash = hashPassword(input.password);

  await db.tx(async (q) => {
    await q.query(
      `UPDATE auth_challenges SET consumed_at = now() WHERE email = $1 AND purpose = 'signup' AND consumed_at IS NULL`,
      [emailLower],
    );
    await q.query(
      `INSERT INTO auth_challenges(email, purpose, code_hash, name, password_hash, expires_at)
       VALUES ($1, 'signup', $2, $3, $4, now() + interval '15 minutes')`,
      [emailLower, codeHash, name, passwordHash],
    );
  });

  await deliverOtpEmail(emailLower, "signup", code, name);
  return { sent: true as const, maskedEmail: maskContact(emailLower, "email"), expiresInMinutes: 15 };
}

/**
 * Starts a passwordless sign-in or password-reset 6-digit OTP challenge.
 */
export async function startEmailCodeChallenge(
  db: Db,
  input: { email: string; purpose: "signin" | "reset" },
) {
  const emailLower = input.email.trim().toLowerCase();
  await ensureNotStaffEmail(db, emailLower);

  if (input.purpose === "reset") {
    const cust = await db.query<{ id: string }>(
      `SELECT id FROM customers
       WHERE lower(email) = $1 AND (google_sub IS NOT NULL OR password_hash IS NOT NULL OR email_verified_at IS NOT NULL)
       LIMIT 1`,
      [emailLower],
    );
    const artist = await db.query<{ id: string }>(
      `SELECT id FROM artists WHERE LOWER(TRIM(email)) = $1 LIMIT 1`,
      [emailLower],
    );
    if (!cust[0] && !artist[0]) {
      // Do not reveal whether the email has an account.
      return { sent: true as const, maskedEmail: maskContact(emailLower, "email"), expiresInMinutes: 15 };
    }
  }

  await checkResendCooldown(db, emailLower, input.purpose);

  const code = String(crypto.randomInt(100_000, 1_000_000));
  const codeHash = hashOtpCode(emailLower, input.purpose, code);

  await db.tx(async (q) => {
    await q.query(
      `UPDATE auth_challenges SET consumed_at = now() WHERE email = $1 AND purpose = $2 AND consumed_at IS NULL`,
      [emailLower, input.purpose],
    );
    await q.query(
      `INSERT INTO auth_challenges(email, purpose, code_hash, expires_at)
       VALUES ($1, $2, $3, now() + interval '15 minutes')`,
      [emailLower, input.purpose, codeHash],
    );
  });

  await deliverOtpEmail(emailLower, input.purpose, code);
  return { sent: true as const, maskedEmail: maskContact(emailLower, "email"), expiresInMinutes: 15 };
}

/**
 * Verifies a 6-digit OTP challenge for signup, passwordless signin, or password reset.
 */
export async function verifyEmailOtpChallenge(
  db: Db,
  input: { email: string; purpose: ChallengePurpose; code: string; newPassword?: string; name?: string },
) {
  const emailLower = input.email.trim().toLowerCase();
  const code = input.code.trim();

  if (input.purpose === "reset" && (!input.newPassword || input.newPassword.length < 8)) {
    throw new EmailAuthError("Enter a new password of at least 8 characters.", 400, "newPassword");
  }

  const rows = await db.query<{
    id: string;
    code_hash: string;
    name: string;
    password_hash: string | null;
    attempts: number;
  }>(
    `SELECT id, code_hash, name, password_hash, attempts
     FROM auth_challenges
     WHERE email = $1 AND purpose = $2 AND consumed_at IS NULL AND expires_at > now()
     ORDER BY created_at DESC
     LIMIT 1`,
    [emailLower, input.purpose],
  );
  const ch = rows[0];
  if (!ch) {
    throw new EmailAuthError("Verification code expired or not found. Request a new code.", 400, "code");
  }
  if (ch.attempts >= 5) {
    throw new EmailAuthError("Too many incorrect attempts. Request a new verification code.", 429, "code");
  }

  const expectedHash = hashOtpCode(emailLower, input.purpose, code);
  if (!safeEqual(expectedHash, ch.code_hash)) {
    const nextAttempts = ch.attempts + 1;
    await db.query(`UPDATE auth_challenges SET attempts = $2 WHERE id = $1`, [ch.id, nextAttempts]);
    throw new EmailAuthError(
      nextAttempts >= 5
        ? "Too many incorrect attempts. Please request a new verification code."
        : "Incorrect verification code. Please check your inbox and try again.",
      nextAttempts >= 5 ? 429 : 400,
      "code",
    );
  }

  const consumed = await db.query<{ id: string }>(
    `UPDATE auth_challenges SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL RETURNING id`,
    [ch.id],
  );
  if (!consumed[0]) {
    throw new EmailAuthError("Verification code has already been used. Request a new code.", 400, "code");
  }

  const passwordHash =
    input.purpose === "reset" && input.newPassword
      ? hashPassword(input.newPassword)
      : ch.password_hash;

  return {
    email: emailLower,
    name: ch.name || input.name?.trim() || null,
    passwordHash,
    replacePassword: input.purpose === "signup" || input.purpose === "reset",
  };
}

const DUMMY_HASH = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86) + "==";

export async function verifyEmailPasswordLogin(
  db: Db,
  input: { email: string; password: string; as?: "auto" | "customer" },
): Promise<
  | { kind: "artist"; artistId: string; email: string }
  | { kind: "customer"; customerId: string | null; email: string; hasArtistAccount: boolean }
> {
  const emailLower = input.email.trim().toLowerCase();
  await ensureNotStaffEmail(db, emailLower);

  const artistRow = (
    await db.query<{
      id: string;
      user_id: string | null;
      email_verified_at: string | null;
      password_hash: string | null;
      active: boolean | null;
    }>(
      `SELECT a.id, a.user_id, a.email_verified_at, u.password_hash, u.active
       FROM artists a
       LEFT JOIN users u ON u.id = a.user_id
       WHERE LOWER(TRIM(a.email)) = $1
       LIMIT 1`,
      [emailLower],
    )
  )[0];

  const custRow = (
    await db.query<{
      id: string;
      password_hash: string | null;
      google_sub: string | null;
      email_verified_at: string | null;
    }>(
      `SELECT id, password_hash, google_sub, email_verified_at
       FROM customers
       WHERE lower(email) = $1
       ORDER BY (password_hash IS NOT NULL) DESC, (google_sub IS NOT NULL) DESC, (email_verified_at IS NOT NULL) DESC
       LIMIT 1`,
      [emailLower],
    )
  )[0];

  if (input.as !== "customer" && artistRow) {
    if (artistRow.user_id && artistRow.active === false) {
      throw new EmailAuthError("This artist account is inactive. Please contact support.", 403);
    }
    const artistPassOk =
      artistRow.password_hash && artistRow.email_verified_at ? verifyPassword(input.password, artistRow.password_hash) : false;
    const custPassOk = custRow?.password_hash ? verifyPassword(input.password, custRow.password_hash) : false;
    if (artistPassOk || custPassOk) {
      return { kind: "artist", artistId: artistRow.id, email: emailLower };
    }
    if (!artistRow.email_verified_at && !custRow?.password_hash) {
      verifyPassword(input.password, DUMMY_HASH);
      throw new EmailAuthError(
        "No password is set for this email yet. Sign in with Google or use an email sign-in code.",
        400,
        "password",
        "no_password",
      );
    }
    throw new EmailAuthError("Incorrect email or password.", 401, "password");
  }

  if (custRow?.password_hash) {
    if (verifyPassword(input.password, custRow.password_hash)) {
      return { kind: "customer", customerId: custRow.id, email: emailLower, hasArtistAccount: !!artistRow };
    }
    throw new EmailAuthError("Incorrect email or password.", 401, "password");
  }

  // If an artist with a verified password signs in at checkout (`as: "customer"`), allow password match.
  if (artistRow?.password_hash && artistRow.email_verified_at && verifyPassword(input.password, artistRow.password_hash)) {
    return { kind: "customer", customerId: custRow?.id ?? null, email: emailLower, hasArtistAccount: true };
  }

  verifyPassword(input.password, DUMMY_HASH);
  if (custRow?.google_sub) {
    throw new EmailAuthError(
      "This email uses Google Sign-In. Click 'Google' below or set a password with 'Forgot password?'.",
      400,
      "password",
      "google_only",
    );
  }
  throw new EmailAuthError("Incorrect email or password.", 401, "password");
}
