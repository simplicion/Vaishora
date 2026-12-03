import { z } from "zod";
import { createPaymentOrder } from "@/server/payments/service";
import { handleError, limit, ok, readJson } from "@/server/http";

const schema = z
  .object({
    bookingToken: z.string().min(20).max(100).optional(),
    groupToken: z.string().min(20).max(100).optional(),
  })
  .refine((v) => !!(v.bookingToken || v.groupToken), "Missing booking or bulk order token");

export async function POST(req: Request) {
  const limited = limit(req, "pay-order", 20, 10 * 60_000);
  if (limited) return limited;
  try {
    const body = schema.parse(await readJson(req));
    return ok(await createPaymentOrder(body));
  } catch (e) {
    return handleError(e);
  }
}
