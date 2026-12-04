import "server-only";
import crypto from "node:crypto";
import type { Queryable } from "./db";
import { getSettings } from "./settings";

function sha256Norm(v: string): string {
  return crypto.createHash("sha256").update(v.trim().toLowerCase()).digest("hex");
}

function normPhoneDigits(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits.length >= 10 ? digits : null;
}

export interface MetaCapiUserData {
  email?: string | null;
  phone?: string | null;
  firstName?: string | null;
  city?: string | null;
  clientIp?: string | null;
  userAgent?: string | null;
}

export async function sendMetaCapiEvent(
  params: {
    eventName: "Purchase" | "Lead" | "CompleteRegistration";
    eventId: string;
    valueInr?: number;
    contentIds?: string[];
    contentName?: string;
    numItems?: number;
    orderId?: string;
    userData?: MetaCapiUserData;
  },
  q?: Queryable,
): Promise<void> {
  const settings = await getSettings(q);
  const token = settings.meta.capi_access_token.trim();
  const pixelIds = settings.meta.pixel_ids.map((x) => x.trim()).filter(Boolean);
  if (!token || pixelIds.length === 0) return;

  const user_data: Record<string, unknown> = {};
  if (params.userData?.email?.trim()) user_data.em = [sha256Norm(params.userData.email)];
  const phone = normPhoneDigits(params.userData?.phone);
  if (phone) user_data.ph = [sha256Norm(phone)];
  if (params.userData?.firstName?.trim()) user_data.fn = [sha256Norm(params.userData.firstName.trim().split(/\s+/)[0])];
  user_data.ct = [sha256Norm(params.userData?.city || "hyderabad")];
  user_data.country = [sha256Norm("in")];
  if (params.userData?.clientIp) user_data.client_ip_address = params.userData.clientIp;
  if (params.userData?.userAgent) user_data.client_user_agent = params.userData.userAgent;

  const custom_data: Record<string, unknown> = {};
  if (typeof params.valueInr === "number") {
    custom_data.value = params.valueInr;
    custom_data.currency = "INR";
  }
  if (params.contentIds?.length) {
    custom_data.content_ids = params.contentIds;
    custom_data.content_type = "product";
  }
  if (params.contentName) custom_data.content_name = params.contentName;
  if (typeof params.numItems === "number") custom_data.num_items = params.numItems;
  if (params.orderId) custom_data.order_id = params.orderId;

  const payload = {
    data: [
      {
        event_name: params.eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: params.eventId,
        action_source: "website",
        user_data,
        custom_data,
      },
    ],
  };

  await Promise.all(
    pixelIds.map(async (pixelId) => {
      try {
        await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(token)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(5000),
        });
      } catch {
        /* never fail booking/payment on analytics */
      }
    }),
  );
}

export async function sendMetaPurchaseForBooking(q: Queryable, bookingId: string): Promise<void> {
  const row = (
    await q.query<{
      code: string;
      total_paise: number;
      design_slug: string;
      design_name: string;
      customer_name: string;
      customer_phone: string | null;
      customer_email: string | null;
      city: string | null;
    }>(
      `SELECT b.code, b.total_paise, b.city, d.slug AS design_slug, d.name AS design_name,
              c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email
       FROM bookings b
       JOIN designs d ON d.id = b.design_id
       JOIN customers c ON c.id = b.customer_id
       WHERE b.id = $1`,
      [bookingId],
    )
  )[0];
  if (!row) return;
  await sendMetaCapiEvent(
    {
      eventName: "Purchase",
      eventId: `purchase_${row.code}`,
      orderId: row.code,
      valueInr: row.total_paise / 100,
      contentIds: [row.design_slug],
      contentName: row.design_name,
      numItems: 1,
      userData: {
        email: row.customer_email,
        phone: row.customer_phone,
        firstName: row.customer_name,
        city: row.city,
      },
    },
    q,
  );
}

export async function sendMetaPurchaseForGroup(q: Queryable, groupId: string): Promise<void> {
  const rows = await q.query<{
    group_code: string;
    total_paise: number;
    design_slug: string;
    customer_name: string;
    customer_phone: string | null;
    customer_email: string | null;
    city: string | null;
  }>(
    `SELECT bg.code AS group_code, bg.total_paise, d.slug AS design_slug, b.city,
            c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email
     FROM booking_groups bg
     JOIN bookings b ON b.group_id = bg.id
     JOIN designs d ON d.id = b.design_id
     JOIN customers c ON c.id = bg.customer_id
     WHERE bg.id = $1`,
    [groupId],
  );
  if (!rows.length) return;
  const first = rows[0];
  await sendMetaCapiEvent(
    {
      eventName: "Purchase",
      eventId: `purchase_${first.group_code}`,
      orderId: first.group_code,
      valueInr: first.total_paise / 100,
      contentIds: rows.map((r) => r.design_slug),
      numItems: rows.length,
      userData: {
        email: first.customer_email,
        phone: first.customer_phone,
        firstName: first.customer_name,
        city: first.city,
      },
    },
    q,
  );
}
