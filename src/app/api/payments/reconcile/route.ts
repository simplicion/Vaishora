import { cookies } from "next/headers";
import { z } from "zod";
import { reconcilePaymentByTarget } from "@/server/payments/service";
import { handleError, limit, ok, readJson } from "@/server/http";

const schema = z
  .object({
    bookingToken: z.string().min(20).max(100).optional(),
    groupToken: z.string().min(20).max(100).optional(),
  })
  .refine((v) => !!(v.bookingToken || v.groupToken), "Missing booking or order token");

export async function POST(req: Request) {
  const limited = limit(req, "pay-reconcile", 30, 10 * 60_000);
  if (limited) return limited;
  try {
    const body = schema.parse(await readJson(req));
    const result = await reconcilePaymentByTarget(body);
    if (result.outcome === "confirmed") {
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
