import { verifyCheckout } from "@/server/payments/service";
import { handleError, limit, ok, readJson } from "@/server/http";
import { verifyPaymentSchema } from "@/lib/schemas";

export async function POST(req: Request) {
  const limited = limit(req, "pay-verify", 30, 10 * 60_000);
  if (limited) return limited;
  try {
    const body = verifyPaymentSchema.parse(await readJson(req));
    const result = await verifyCheckout(body);
    return ok({ outcome: result.outcome });
  } catch (e) {
    return handleError(e);
  }
}
