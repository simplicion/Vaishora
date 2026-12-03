import { z } from "zod";
import { getDb } from "@/server/db";
import { getCustomer, startCustomerSession } from "@/server/customer-auth";
import { fail, handleError, limit, ok, readJson } from "@/server/http";
import { phoneSchema } from "@/lib/schemas";

// Guest checkout fallback: lets a customer enter their details without signing in first.
// Submitted details always overwrite unverified guest rows so a guest session can never read
// someone else's saved address. Accounts verified with Google, Email, or passwords must sign in.
const schema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  phone: phoneSchema,
  email: z.string().trim().email("Enter a valid email").max(120),
  gender: z.enum(["female", "male", "non_binary", "prefer_not_to_say"], { error: "Choose an option" }),
  website: z.string().max(0).optional(),
});

export async function POST(req: Request) {
  const limited = limit(req, "guest", 10, 10 * 60_000);
  if (limited) return limited;
  try {
    const p = schema.parse(await readJson(req));
    const db = await getDb();
    const id = await db.tx(async (q) => {
      const existing = (
        await q.query<{
          id: string;
          identity_sub: string | null;
          google_sub: string | null;
          password_hash: string | null;
          email_verified_at: string | null;
        }>(`SELECT id, identity_sub, google_sub, password_hash, email_verified_at FROM customers WHERE phone = $1`, [p.phone])
      )[0];
      if (existing && (existing.identity_sub || existing.google_sub || existing.password_hash || existing.email_verified_at)) {
        return null;
      }
      // A guest session never sees earlier saved addresses of this phone number: they are cleared.
      const vals = [p.name, p.phone, p.email, p.gender];
      if (existing) {
        await q.query(
          `UPDATE customers SET name=$2, phone=$3, email=$4, gender=$5, address_line=NULL, locality_id=NULL, landmark=NULL, profile_completed_at=now(), updated_at=now() WHERE id=$1`,
          [existing.id, ...vals],
        );
        await q.query(`DELETE FROM customer_addresses WHERE customer_id = $1`, [existing.id]);
        return existing.id;
      }
      const r = await q.query<{ id: string }>(
        `INSERT INTO customers(name, phone, email, gender, profile_completed_at) VALUES ($1,$2,$3,$4,now()) RETURNING id`,
        vals,
      );
      return r[0].id;
    });
    if (!id) return fail("This number has a VAISHORA account. Please sign in to continue.", 409, { field: "phone" });
    await startCustomerSession(id, db);
    return ok({ customer: await getCustomer(id, db) });
  } catch (e) {
    return handleError(e);
  }
}
