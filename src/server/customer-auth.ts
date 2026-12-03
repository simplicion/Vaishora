import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { getDb, Queryable } from "./db";
import { randomToken, sha256 } from "./crypto";
import { sharedCookieDomain } from "./env";

// Customer accounts. Customers can sign in/sign up via Google OAuth or Email, or check out as a
// guest; we keep our own signed/hashed session cookie (vsh_customer). Admin/staff/artist sessions
// are separate (see auth.ts and artist-auth.ts).

const COOKIE = "vsh_customer";
const SESSION_DAYS = 30;

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  gender: "female" | "male" | "non_binary" | "prefer_not_to_say" | null;
  address_line: string | null;
  locality_id: number | null;
  landmark: string | null;
  profile_complete: boolean;
}

const SELECT = `SELECT id, name, phone, email, gender, address_line, locality_id, landmark,
  (profile_completed_at IS NOT NULL OR (length(trim(name)) >= 2 AND phone IS NOT NULL AND length(trim(phone)) >= 10)) AS profile_complete FROM customers`;

export async function startCustomerSession(customerId: string, q?: Queryable) {
  const db = q ?? (await getDb());
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.query(`INSERT INTO customer_sessions(id, customer_id, expires_at) VALUES ($1, $2, $3)`, [sha256(token), customerId, expires.toISOString()]);
  await db.query(`UPDATE customers SET last_login_at = now() WHERE id = $1`, [customerId]);
  await db.query(`DELETE FROM customer_sessions WHERE expires_at < now()`);
  const domain = sharedCookieDomain();
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
    ...(domain ? { domain } : {}),
  });
}

export async function endCustomerSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await (await getDb()).query(`DELETE FROM customer_sessions WHERE id = $1`, [sha256(token)]);
  const domain = sharedCookieDomain();
  if (domain) jar.delete({ name: COOKIE, path: "/", domain });
  else jar.delete(COOKIE);
}

const currentCustomerCached = cache(async (): Promise<Customer | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const rows = await db.query<Customer>(
    `${SELECT} WHERE id = (SELECT customer_id FROM customer_sessions WHERE id = $1 AND expires_at > now())`,
    [sha256(token)],
  );
  return rows[0] ?? null;
});

export async function currentCustomer(q?: Queryable): Promise<Customer | null> {
  if (!q) return currentCustomerCached();
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const rows = await q.query<Customer>(
    `${SELECT} WHERE id = (SELECT customer_id FROM customer_sessions WHERE id = $1 AND expires_at > now())`,
    [sha256(token)],
  );
  return rows[0] ?? null;
}

export async function getCustomer(id: string, q?: Queryable): Promise<Customer | null> {
  const db = q ?? (await getDb());
  return (await db.query<Customer>(`${SELECT} WHERE id = $1`, [id]))[0] ?? null;
}

/** Contact details needed to book. The address is chosen per booking from the saved addresses. */
export function isProfileComplete(c: Customer) {
  return !!(c.name && c.phone && c.email && c.gender);
}
