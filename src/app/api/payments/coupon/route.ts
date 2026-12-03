import { applyCouponToPendingOrder } from "@/server/bookings";
import { handleError, limit, ok, readJson } from "@/server/http";
import { applyCouponSchema } from "@/lib/schemas";

export async function POST(req: Request) {
  const limited = limit(req, "pay-coupon", 30, 10 * 60_000);
  if (limited) return limited;
  try {
    const body = applyCouponSchema.parse(await readJson(req));
    const result = await applyCouponToPendingOrder(body);
    return ok(result);
  } catch (e) {
    return handleError(e);
  }
}
