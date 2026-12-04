import { createBulkBooking } from "@/server/bookings";
import { createPaymentOrder } from "@/server/payments/service";
import { currentCustomer, isProfileComplete } from "@/server/customer-auth";
import { fail, handleError, limit, ok, readJson } from "@/server/http";
import { bulkBookingRequestSchema } from "@/lib/schemas";

export async function POST(req: Request) {
  const limited = limit(req, "booking-bulk", 10, 10 * 60_000);
  if (limited) return limited;
  try {
    const raw = (await readJson(req)) as Record<string, unknown>;
    if (typeof raw?.website === "string" && raw.website.length > 0) return fail("Request rejected", 400);
    const customer = await currentCustomer();
    if (!customer) return fail("Please sign in to confirm your bookings.", 401, { code: "auth_required" });
    if (!isProfileComplete(customer)) return fail("Please complete your details first.", 409, { code: "profile_incomplete" });
    const body = bulkBookingRequestSchema.parse(raw);
    const key = req.headers.get("idempotency-key");
    const idem = key && /^[A-Za-z0-9_-]{16,80}$/.test(key) ? key : null;
    const grp = await createBulkBooking(body, idem, customer.id);
    const paymentOrder = await createPaymentOrder({ groupToken: grp.groupToken }).catch(() => null);
    return ok({ ...grp, paymentOrder }, { status: 201 });
  } catch (e) {
    return handleError(e);
  }
}
