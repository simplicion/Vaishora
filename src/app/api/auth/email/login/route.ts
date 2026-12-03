import { z } from "zod";
import { getDb } from "@/server/db";
import { completeVerifiedSignIn, maskContact, resolveCustomerIdForIdentity } from "@/server/auth-common";
import { startArtistSession } from "@/server/artist-auth";
import { getCustomer, startCustomerSession } from "@/server/customer-auth";
import { EmailAuthError, verifyEmailPasswordLogin } from "@/server/email-auth";
import { fail, handleError, limit, ok, readJson } from "@/server/http";

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(120),
  password: z.string().min(1, "Enter your password").max(128),
  as: z.enum(["auto", "customer"]).optional(),
  artistMode: z.boolean().optional(),
});

export async function POST(req: Request) {
  const limited = limit(req, "email-login", 20, 10 * 60_000);
  if (limited) return limited;

  try {
    const b = schema.parse(await readJson(req, 10_000));
    const db = await getDb();
    const res = await verifyEmailPasswordLogin(db, {
      email: b.email,
      password: b.password,
      as: b.as,
    });

    if (res.kind === "artist") {
      await startArtistSession(res.artistId, { emailVerified: true });
      const artistName = (await db.query<{ name: string }>(`SELECT name FROM artists WHERE id = $1`, [res.artistId]))[0]?.name ?? null;
      const customerId = await db.tx((q) =>
        resolveCustomerIdForIdentity(q, {
          provider: "email",
          sub: "",
          email: res.email,
          emailVerified: true,
          name: artistName,
          phone: null,
          phoneVerified: false,
        }),
      );
      await startCustomerSession(customerId, db);
      if (b.artistMode) {
        return ok({ role: "artist", redirect: "/artist-portal" });
      }
      return ok({ role: "customer", customer: await getCustomer(customerId, db) });
    }

    if (res.customerId) {
      await db.query(`UPDATE customers SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1`, [res.customerId]);
      await startCustomerSession(res.customerId, db);
      return ok({
        role: "customer",
        customer: await getCustomer(res.customerId, db),
        artistCheck: res.hasArtistAccount ? undefined : { reason: "not_found", email: maskContact(res.email, "email"), phone: null },
      });
    }

    const completed = await completeVerifiedSignIn(
      db,
      {
        provider: "email",
        sub: "",
        email: res.email,
        emailVerified: true,
        name: null,
        phone: null,
        phoneVerified: false,
      },
      { as: "customer" },
    );
    return ok(completed);
  } catch (e) {
    if (e instanceof EmailAuthError) {
      return fail(e.message, e.status, { ...(e.field ? { field: e.field } : {}), ...(e.code ? { code: e.code } : {}) });
    }
    return handleError(e);
  }
}
