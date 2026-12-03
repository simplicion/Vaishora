import { getDb } from "@/server/db";
import { quoteForBulk } from "@/server/bookings";
import { handleError, limit, ok, readJson } from "@/server/http";
import { bulkQuoteRequestSchema } from "@/lib/schemas";

export async function POST(req: Request) {
  const limited = limit(req, "quote-bulk", 120, 60_000);
  if (limited) return limited;
  try {
    const body = bulkQuoteRequestSchema.parse(await readJson(req));
    const db = await getDb();
    const bulk = await quoteForBulk(db, body.items, body.couponCode, body.paymentMode);
    return ok({
      items: bulk.items.map((it) => ({
        itemId: it.itemId,
        design: {
          slug: it.design.slug,
          name: it.design.name,
          region: it.design.region,
          category_name: it.design.category_name,
          artist_id: it.design.artist_id,
          artist_name: it.design.artist_name,
        },
        quote: it.quote,
      })),
      subtotal_paise: bulk.subtotal_paise,
      discount_paise: bulk.discount_paise,
      fee_paise: bulk.fee_paise,
      tax_paise: bulk.tax_paise,
      total_paise: bulk.total_paise,
      advance_paise: bulk.advance_paise,
      balance_paise: bulk.balance_paise,
      total_duration_minutes: bulk.total_duration_minutes,
      coupon: bulk.coupon,
    });
  } catch (e) {
    return handleError(e);
  }
}
