import { getDb } from "@/server/db";
import { quoteForBulk } from "@/server/bookings";
import { computeBulkDaySlots, expireStaleHolds, FIXED_BOOKING_SLOT_MINUTES } from "@/server/availability";
import { handleError, limit, ok, readJson } from "@/server/http";
import { bulkSlotRequestSchema } from "@/lib/schemas";

export async function POST(req: Request) {
  const limited = limit(req, "slots-bulk", 90, 60_000);
  if (limited) return limited;
  try {
    const body = bulkSlotRequestSchema.parse(await readJson(req));
    const db = await getDb();
    await expireStaleHolds(db);
    const bulk = await quoteForBulk(db, body.items);
    const result = await computeBulkDaySlots(
      db,
      bulk.items.map((it) => ({
        itemId: it.itemId,
        date: body.date,
        durationMinutes: FIXED_BOOKING_SLOT_MINUTES,
        localityId: body.localityId,
        categorySlug: it.design.category_slug,
        eligibility: it.design.artist_eligibility,
        artistId: it.design.artist_id,
      })),
      bulk.settings,
    );
    return ok(result);
  } catch (e) {
    return handleError(e);
  }
}
