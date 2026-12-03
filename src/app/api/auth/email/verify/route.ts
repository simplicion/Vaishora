import { z } from "zod";
import { getDb } from "@/server/db";
import { AuthCommonError, completeVerifiedSignIn } from "@/server/auth-common";
import { EmailAuthError, verifyEmailOtpChallenge } from "@/server/email-auth";
import { fail, handleError, limit, ok, readJson } from "@/server/http";

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(120),
  purpose: z.enum(["signup", "signin", "reset"]),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your email"),
  newPassword: z.string().min(8, "Use a password of at least 8 characters").max(128).optional(),
  name: z.string().trim().max(80).optional(),
  as: z.enum(["auto", "customer"]).optional(),
  artistMode: z.boolean().optional(),
});

export async function POST(req: Request) {
  const limited = limit(req, "email-verify", 25, 10 * 60_000);
  if (limited) return limited;

  try {
    const b = schema.parse(await readJson(req, 10_000));
    const db = await getDb();
    const verified = await verifyEmailOtpChallenge(db, {
      email: b.email,
      purpose: b.purpose,
      code: b.code,
      newPassword: b.newPassword,
      name: b.name,
    });

    const result = await completeVerifiedSignIn(
      db,
      {
        provider: "email",
        sub: "",
        email: verified.email,
        emailVerified: true,
        name: verified.name,
        phone: null,
        phoneVerified: false,
      },
      {
        as: b.as,
        artistMode: b.artistMode,
        passwordHash: verified.passwordHash,
        replacePassword: verified.replacePassword,
      },
    );

    // Keep customer password in sync if an artist with a matching email reset/set a password.
    if (result.role === "artist" && verified.passwordHash && verified.replacePassword) {
      await db.query(
        `UPDATE customers
         SET password_hash = $2, email_verified_at = COALESCE(email_verified_at, now()), updated_at = now()
         WHERE lower(email) = $1 AND (google_sub IS NOT NULL OR email_verified_at IS NOT NULL OR password_hash IS NOT NULL)`,
        [verified.email, verified.passwordHash],
      );
    }

    return ok(result);
  } catch (e) {
    if (e instanceof EmailAuthError || e instanceof AuthCommonError) {
      return fail(e.message, e.status, { ...(e.field ? { field: e.field } : {}), ...(e.code ? { code: e.code } : {}) });
    }
    return handleError(e);
  }
}
