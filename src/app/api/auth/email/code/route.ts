import { z } from "zod";
import { getDb } from "@/server/db";
import { EmailAuthError, startEmailCodeChallenge } from "@/server/email-auth";
import { fail, handleError, limit, ok, readJson } from "@/server/http";

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(120),
  purpose: z.enum(["signin", "reset"]).default("signin"),
});

export async function POST(req: Request) {
  const limited = limit(req, "email-code", 12, 10 * 60_000);
  if (limited) return limited;

  try {
    const b = schema.parse(await readJson(req, 10_000));
    const db = await getDb();
    const res = await startEmailCodeChallenge(db, {
      email: b.email,
      purpose: b.purpose,
    });
    return ok(res);
  } catch (e) {
    if (e instanceof EmailAuthError) {
      return fail(e.message, e.status, { ...(e.field ? { field: e.field } : {}), ...(e.code ? { code: e.code } : {}) });
    }
    return handleError(e);
  }
}
