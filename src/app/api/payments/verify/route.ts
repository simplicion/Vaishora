import { cookies } from "next/headers";
import { verifyCheckout } from "@/server/payments/service";
import { handleError, limit, ok, readJson } from "@/server/http";
import { verifyPaymentSchema } from "@/lib/schemas";

export async function POST(req: Request) {
  const limited = limit(req, "pay-verify", 30, 10 * 60_000);
  if (limited) return limited;
  try {
    const body = verifyPaymentSchema.parse(await readJson(req));
    const result = await verifyCheckout(body);
    if (result.outcome === "captured" || result.outcome === "pending") {
      const val = body.groupToken ? `g:${body.groupToken}` : body.bookingToken ? `b:${body.bookingToken}` : "";
      if (val) {
        (await cookies()).set("vsh_last_success", val, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/booking/success",
          maxAge: 600,
        });
      }
    }
    return ok({ outcome: result.outcome });
  } catch (e) {
    return handleError(e);
  }
}
