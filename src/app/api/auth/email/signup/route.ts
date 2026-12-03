import { z } from "zod";
import { getDb } from "@/server/db";
import { EmailAuthError, startEmailSignupChallenge } from "@/server/email-auth";
import { fail, handleError, limit, ok, readJson } from "@/server/http";

const schema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(120),
  password: z.string().min(8, "Use a password of at least 8 characters").max(128),
  website: z.string().max(0).optional(),
});

export async function POST(req: Request) {
  const limited = limit(req, "email-signup", 12, 10 * 60_000);
  if (limited) return limited;

  try {
    const raw = (await readJson(req, 10_000)) as Record<string, unknown>;
    if (typeof raw?.website === "string" && raw.website.length > 0) return fail("Request rejected", 400);
    const b = schema.parse(raw);
    const db = await getDb();
    const res = await startEmailSignupChallenge(db, {
      name: b.name,
      email: b.email,
      password: b.password,
    });
    return ok(res);
  } catch (e) {
    if (e instanceof EmailAuthError) {
      return fail(e.message, e.status, { ...(e.field ? { field: e.field } : {}), ...(e.code ? { code: e.code } : {}) });
    }
    return handleError(e);
  }
}
