// Integration tests against a real (in-memory) PostgreSQL via PGlite, using the actual
// migrations. Verifies double-booking prevention, hold expiry, idempotency and payments.
import crypto from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import {
  applyCouponToPendingOrder,
  BookingError,
  createBooking,
  createBulkBooking,
  getBookingById,
  getBookingByToken,
  getBookingGroupByToken,
  quoteForBulk,
  transitionBooking,
} from "@/server/bookings";
import { getDesignById } from "@/server/catalog";
import { computeBulkDaySlots, computeDaySlots, expireStaleHolds } from "@/server/availability";
import { getSettings, setSetting } from "@/server/settings";
import { applyPayment, cancelWithRefund, createPaymentOrder, handleRazorpayWebhook, verifyCheckout } from "@/server/payments/service";
import { mockCompletePayment } from "@/server/payments/provider";
import { addDays, istDateString } from "@/lib/time";
import type { BookingRequest } from "@/lib/schemas";

let localityId = 0;
const date = addDays(istDateString(), 3);

type Over = Partial<BookingRequest> & { customer?: { name: string; phone: string } };

async function customerId(c: { name: string; phone: string }) {
  const db = await getDb();
  const rows = await db.query<{ id: string }>(
    `INSERT INTO customers(name, phone, email, gender, address_line, locality_id, profile_completed_at)
     VALUES ($1, $2, $3, 'female', 'Flat 1, Test Street', $4, now())
     ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    [c.name, c.phone, `${c.phone.slice(-4)}@example.com`, localityId],
  );
  return rows[0].id;
}

/** Creates a booking as a signed-in customer (default customer: Asha). */
async function book(over: Over, idem: string) {
  const { customer = { name: "Asha", phone: "+919876543210" }, ...rest } = over;
  return createBooking(request(rest), idem, await customerId(customer));
}

function request(over: Partial<BookingRequest> = {}): BookingRequest {
  return {
    designSlug: "test-design",
    options: {},
    specialRequirements: "",
    address: { line: "Flat 1, Test Street", localityId, city: "Hyderabad", landmark: "", instructions: "" },
    date,
    startMinute: 10 * 60,
    acceptPolicy: true,
    ...over,
  } as BookingRequest;
}

beforeAll(async () => {
  const db = await getDb();
  await db.query(`INSERT INTO design_categories(slug, name) VALUES ('mandala', 'Mandala')`);
  await db.query(
    `INSERT INTO designs(slug, name, category_slug, region, complexity, duration_minutes, base_price_paise, status)
     VALUES ('test-design', 'Test Design', 'mandala', 'palm', 'moderate', 60, 99900, 'active')`,
  );
  await db.query(`INSERT INTO pricing_rules(code, group_code, label, is_default) VALUES ('hands_one','hands','One hand',true), ('side_front','side','Front',true), ('coverage_full','coverage','Full',true)`);
  localityId = (await db.query<{ id: number }>(`INSERT INTO localities(name, zone) VALUES ('Kondapur','West') RETURNING id`))[0].id;
  const artist = (await db.query<{ id: string }>(`INSERT INTO artists(slug, name, phone, status, is_published) VALUES ('only-artist','Only Artist','+919000000001','active', true) RETURNING id`))[0].id;
  await db.query(`INSERT INTO artist_services VALUES ($1, 'mandala')`, [artist]);
  await db.query(`INSERT INTO artist_service_areas VALUES ($1, $2)`, [artist, localityId]);
  for (let wd = 0; wd < 7; wd++) await db.query(`INSERT INTO artist_availability(artist_id, weekday, start_minute, end_minute) VALUES ($1,$2,540,1200)`, [artist, wd]);
  await db.tx((q) => setSetting(q, "lead_time_hours", 0));
});

describe("availability and booking", () => {
  it("offers slots only within the artist's hours", async () => {
    const db = await getDb();
    const day = await computeDaySlots(db, { date, durationMinutes: 60, localityId, categorySlug: "mandala", eligibility: "standard" }, await getSettings());
    const available = day.slots.filter((s) => s.available).map((s) => s.start_minute);
    expect(available[0]).toBe(9 * 60);
    expect(available.at(-1)).toBe(19 * 60);
    expect(day.slots.find((s) => s.start_minute === 8 * 60)?.reason).toBe("no_artist");
  });

  it("never double-books one artist, even for simultaneous requests", async () => {
    const results = await Promise.allSettled([
      book({}, "idem-aaaaaaaaaaaaaaaa1"),
      book({ customer: { name: "Bina", phone: "+919876543211" } }, "idem-aaaaaaaaaaaaaaaa2"),
      book({ customer: { name: "Chitra", phone: "+919876543212" }, startMinute: 10 * 60 + 30 }, "idem-aaaaaaaaaaaaaaaa3"),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(2);
    for (const f of failed) expect((f.reason as BookingError).code).toBe("slot_taken");
  });

  it("blocks the buffer around an existing booking", async () => {
    const db = await getDb();
    const day = await computeDaySlots(db, { date, durationMinutes: 60, localityId, categorySlug: "mandala", eligibility: "standard" }, await getSettings());
    const s = (m: number) => day.slots.find((x) => x.start_minute === m)!;
    expect(s(10 * 60).available).toBe(false);
    expect(s(11 * 60 + 30).available).toBe(false); // 11:00 end + 45 min buffer on both sides
    expect(s(12 * 60 + 30).available).toBe(true);
  });

  it("is idempotent for retried requests with the same key", async () => {
    const a = await book({ startMinute: 15 * 60, date: addDays(date, 1) }, "idem-retry-0000000001");
    const b = await book({ startMinute: 15 * 60, date: addDays(date, 1) }, "idem-retry-0000000001");
    expect(b.id).toBe(a.id);
    expect(b.token).toBe(a.token);
  });

  it("enforces the exclusion constraint at the database level", async () => {
    const db = await getDb();
    const existing = (await db.query<{ artist_id: string; customer_id: string; design_id: string }>(`SELECT artist_id, customer_id, design_id FROM bookings WHERE status = 'pending_payment' LIMIT 1`))[0];
    await expect(
      db.query(
        `INSERT INTO bookings(code, access_token_hash, customer_id, design_id, artist_id, status, starts_at, ends_at, block, duration_minutes, address_line, locality_id, city, subtotal_paise, total_paise, advance_paise)
         SELECT 'VSH-ZZZZZZ', 'x', $1, $2, $3, 'confirmed', starts_at, ends_at, block, 60, 'x', locality_id, 'Hyderabad', 1, 1, 1 FROM bookings WHERE artist_id = $3 LIMIT 1`,
        [existing.customer_id, existing.design_id, existing.artist_id],
      ),
    ).rejects.toMatchObject({ code: "23P01" });
  });

  it("releases expired unpaid holds", async () => {
    const db = await getDb();
    const b = await book({ startMinute: 17 * 60, date: addDays(date, 2) }, "idem-expire-000000001");
    await db.query(`UPDATE bookings SET hold_expires_at = now() - interval '1 minute' WHERE id = $1`, [b.id]);
    expect(await expireStaleHolds(db)).toBeGreaterThanOrEqual(1);
    expect((await getBookingById(b.id))!.status).toBe("expired");
    const again = await book({ startMinute: 17 * 60, date: addDays(date, 2), customer: { name: "Divya", phone: "+919876543219" } }, "idem-expire-000000002");
    expect(again.status).toBe("pending_payment");
  });
});

describe("payments", () => {
  it("rejects a forged signature and confirms only after server-side verification", async () => {
    const b = await book({ startMinute: 13 * 60, date: addDays(date, 3) }, "idem-pay-00000000001");
    const order = await createPaymentOrder(b.token);
    await expect(verifyCheckout({ bookingToken: b.token, razorpay_order_id: order.orderId, razorpay_payment_id: "pay_fake", razorpay_signature: "deadbeef" })).rejects.toThrow(/signature/i);
    expect((await getBookingById(b.id))!.status).toBe("pending_payment");

    const sig = mockCompletePayment(order.orderId, order.amount, "success");
    const r = await verifyCheckout({ bookingToken: b.token, ...sig });
    expect(r.outcome).toBe("captured");
    const after = await getBookingById(b.id);
    expect(after!.status).toBe("awaiting_artist_confirmation");
    expect(after!.paid_paise).toBe(order.amount);

    // Replaying the same confirmation (e.g. webhook after callback) changes nothing.
    const db = await getDb();
    const p = { id: sig.razorpay_payment_id, order_id: order.orderId, amount: order.amount, currency: "INR", status: "captured" as const };
    await db.tx((q) => applyPayment(q, p, "webhook"));
    const history = await db.query(`SELECT 1 FROM booking_status_history WHERE booking_id = $1 AND to_status = 'paid'`, [b.id]);
    expect(history).toHaveLength(1);
  });

  it("records failed payments without confirming the booking and resolves the selected design", async () => {
    const db = await getDb();
    const artist = (await db.query<{ id: string }>(`SELECT id FROM artists WHERE slug = 'only-artist'`))[0].id;
    const designRow = (
      await db.query<{ id: string }>(
        `INSERT INTO designs(slug, name, category_slug, region, complexity, duration_minutes, base_price_paise, status, artist_id)
         VALUES ('peacock-test', 'Peacock Design', 'mandala', 'back', 'moderate', 60, 45000, 'active', $1)
         RETURNING id`,
        [artist],
      )
    )[0];
    await db.query(`INSERT INTO design_photos(design_id, url, sort) VALUES ($1, '/uploads/peacock.webp', 0)`, [designRow.id]);

    const b = await book(
      { designSlug: "peacock-test", startMinute: 13 * 60, date: addDays(date, 4) },
      "idem-pay-00000000002",
    );
    const order = await createPaymentOrder(b.token);
    const sig = mockCompletePayment(order.orderId, order.amount, "failure");
    const r = await verifyCheckout({ bookingToken: b.token, ...sig });
    expect(r.outcome).toBe("failed");

    const view = await getBookingByToken(b.token);
    expect(view).not.toBeNull();
    expect(view!.status).toBe("pending_payment");
    expect(view!.design_id).toBe(designRow.id);

    const design = await getDesignById(view!.design_id);
    expect(design).not.toBeNull();
    expect(design!.name).toBe("Peacock Design");
    expect(design!.category_name).toBe("Mandala");
    expect(design!.artist_name).toBe("Only Artist");
    expect(design!.photos).toEqual(["/uploads/peacock.webp"]);
  });

  it("refuses amount mismatches", async () => {
    const b = await book({ startMinute: 13 * 60, date: addDays(date, 5), customer: { name: "Esha", phone: "+919876543218" } }, "idem-pay-00000000003");
    const order = await createPaymentOrder(b.token);
    const db = await getDb();
    await expect(
      db.tx((q) => applyPayment(q, { id: "pay_x", order_id: order.orderId, amount: order.amount - 100, currency: "INR", status: "captured" }, "webhook")),
    ).rejects.toThrow(/amount/i);
    expect((await getBookingById(b.id))!.status).toBe("pending_payment");
  });

  it("does not allow skipping states", async () => {
    const db = await getDb();
    const b = await book({ startMinute: 13 * 60, date: addDays(date, 6), customer: { name: "Farah", phone: "+919876543217" } }, "idem-pay-00000000004");
    await expect(db.tx((q) => transitionBooking(q, b.id, "completed", { type: "admin" }))).rejects.toThrow();
  });

  it("cancels with a refund, records it, and settles the booking as refunded", async () => {
    const db = await getDb();
    const b = await book({ startMinute: 13 * 60, date: addDays(date, 7), customer: { name: "Gita", phone: "+919876543216" } }, "idem-refund-000000001");
    const order = await createPaymentOrder(b.token);
    await verifyCheckout({ bookingToken: b.token, ...mockCompletePayment(order.orderId, order.amount, "success") });
    const half = Math.floor(order.amount / 2 / 100) * 100;
    const r1 = await cancelWithRefund(b.id, half, { type: "admin" }, "Partial refund test");
    expect(r1.refunded).toBe(half);
    let after = await getBookingById(b.id);
    expect(after!.status).toBe("refunded");
    expect(after!.refunded_paise).toBe(half);
    const pay = await db.query<{ status: string }>(`SELECT status FROM payments WHERE booking_id = $1 AND status <> 'failed'`, [b.id]);
    expect(pay[0].status).toBe("partially_refunded");
    // Refunding more than was paid is impossible.
    await expect(cancelWithRefund(b.id, order.amount, { type: "admin" }, "Too much")).rejects.toThrow();
    after = await getBookingById(b.id);
    expect(after!.refunded_paise).toBe(half);
  });

  it("cancels an unpaid booking without touching payments", async () => {
    const b = await book({ startMinute: 13 * 60, date: addDays(date, 8), customer: { name: "Hema", phone: "+919876543215" } }, "idem-refund-000000002");
    const r = await cancelWithRefund(b.id, 0, { type: "customer" }, "Changed plans");
    expect(r.refunded).toBe(0);
    expect((await getBookingById(b.id))!.status).toBe("cancelled");
  });

  it("late payment after hold expiry: keeps the slot if free, otherwise needs manual assignment", async () => {
    const db = await getDb();
    const d = addDays(date, 9);
    // free case
    const a = await book({ startMinute: 13 * 60, date: d, customer: { name: "Indu", phone: "+919876543214" } }, "idem-late-0000000001");
    const oa = await createPaymentOrder(a.token);
    await db.query(`UPDATE bookings SET hold_expires_at = now() - interval '1 minute' WHERE id = $1`, [a.id]);
    await expireStaleHolds(db);
    await verifyCheckout({ bookingToken: a.token, ...mockCompletePayment(oa.orderId, oa.amount, "success") });
    expect((await getBookingById(a.id))!.status).toBe("awaiting_artist_confirmation");
    // taken case
    const b = await book({ startMinute: 16 * 60, date: d, customer: { name: "Jaya", phone: "+919876543213" } }, "idem-late-0000000002");
    const ob = await createPaymentOrder(b.token);
    await db.query(`UPDATE bookings SET hold_expires_at = now() - interval '1 minute' WHERE id = $1`, [b.id]);
    await expireStaleHolds(db);
    await book({ startMinute: 16 * 60, date: d, customer: { name: "Kavya", phone: "+919876543212" } }, "idem-late-0000000003");
    await verifyCheckout({ bookingToken: b.token, ...mockCompletePayment(ob.orderId, ob.amount, "success") });
    const after = await getBookingById(b.id);
    expect(after!.status).toBe("awaiting_artist_assignment");
    expect(after!.artist_id).toBeNull();
  });

  it("verifies and deduplicates Razorpay webhooks to confirm bookings", async () => {
    const db = await getDb();
    const b = await book({ startMinute: 13 * 60, date: addDays(date, 10), customer: { name: "Lata", phone: "+919876543211" } }, "idem-wh-0000000001");
    await db.query(
      `INSERT INTO payments(booking_id, provider, provider_order_id, amount_paise, status) VALUES ($1, 'razorpay', 'order_rzp_wh_1', $2, 'created')`,
      [b.id, b.advance_paise],
    );

    vi.stubEnv("PAYMENT_PROVIDER", "razorpay");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_wh");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "rzp_secret_wh");
    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "whsec_integration_test");

    try {
      const payload = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_rzp_wh_1",
              order_id: "order_rzp_wh_1",
              amount: b.advance_paise,
              currency: "INR",
              status: "captured",
              method: "upi",
            },
          },
        },
      });
      const sig = crypto.createHmac("sha256", "whsec_integration_test").update(payload).digest("hex");

      await expect(handleRazorpayWebhook(payload, "bad_sig", "evt_rzp_1")).rejects.toThrow(/signature/i);
      const first = await handleRazorpayWebhook(payload, sig, "evt_rzp_1");
      expect(first).toEqual({ duplicate: false });
      expect((await getBookingById(b.id))!.status).toBe("awaiting_artist_confirmation");

      const replay = await handleRazorpayWebhook(payload, sig, "evt_rzp_1");
      expect(replay).toEqual({ duplicate: true });

      const unknownOrderBody = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { id: "pay_other", order_id: "order_unrelated", amount: 10000, currency: "INR", status: "captured" } } },
      });
      const unknownSig = crypto.createHmac("sha256", "whsec_integration_test").update(unknownOrderBody).digest("hex");
      await expect(handleRazorpayWebhook(unknownOrderBody, unknownSig, "evt_rzp_unknown")).resolves.toEqual({ duplicate: false });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("bulk booking", () => {
  let artistBId = "";
  const bulkDate = addDays(date, 25);

  beforeAll(async () => {
    const db = await getDb();
    const artistB = (
      await db.query<{ id: string }>(
        `INSERT INTO artists(slug, name, phone, status, is_published)
         VALUES ('artist-b', 'Artist B', '+919000000002', 'active', true) RETURNING id`,
      )
    )[0];
    artistBId = artistB.id;
    await db.query(`INSERT INTO artist_services VALUES ($1, 'mandala')`, [artistBId]);
    await db.query(`INSERT INTO artist_service_areas VALUES ($1, $2)`, [artistBId, localityId]);
    for (let wd = 0; wd < 7; wd++) {
      await db.query(`INSERT INTO artist_availability(artist_id, weekday, start_minute, end_minute) VALUES ($1,$2,540,1200)`, [artistBId, wd]);
    }
    await db.query(
      `INSERT INTO designs(slug, name, category_slug, region, complexity, duration_minutes, base_price_paise, artist_id, status, review_status)
       VALUES ('artist-b-design', 'Artist B Bridal', 'mandala', 'palm', 'intricate', 90, 149900, $1, 'active', 'approved')`,
      [artistBId],
    );
    await db.query(
      `INSERT INTO coupons(code, kind, value, min_order_paise) VALUES ('BULK10', 'percent', 10, 100000)`,
    );
  });

  it("quotes multiple designs proportionally with a combined coupon and single fee", async () => {
    const db = await getDb();
    const bulk = await quoteForBulk(
      db,
      [
        { itemId: "item-1", designSlug: "test-design", options: { people: 1 } },
        { itemId: "item-2", designSlug: "artist-b-design", options: { people: 1 } },
      ],
      "BULK10",
    );
    expect(bulk.items).toHaveLength(2);
    expect(bulk.subtotal_paise).toBe(bulk.items[0].quote.subtotal_paise + bulk.items[1].quote.subtotal_paise);
    expect(bulk.coupon?.applied).toBe(true);
    expect(bulk.discount_paise).toBe(
      bulk.items.reduce((s, it) => s + it.quote.discount_paise, 0),
    );
    expect(bulk.advance_paise).toBe(
      bulk.items.reduce((s, it) => s + it.quote.advance_paise, 0),
    );
    expect(bulk.total_duration_minutes).toBe(150);
  });

  it("computes simultaneous slots across distinct artists and detects same-artist conflicts", async () => {
    const db = await getDb();
    const settings = await getSettings(db);
    const dB = await db.query<{ id: string }>(`SELECT id FROM designs WHERE slug = 'artist-b-design'`);
    expect(dB[0]).toBeTruthy();

    // Two distinct eligible sets (one fixed to artistB, one flexible platform design) -> simultaneous OK
    const distinct = await computeBulkDaySlots(
      db,
      [
        { itemId: "a1", date: bulkDate, durationMinutes: 60, localityId, categorySlug: "mandala", eligibility: "standard", artistId: null },
        { itemId: "a2", date: bulkDate, durationMinutes: 90, localityId, categorySlug: "mandala", eligibility: "standard", artistId: artistBId },
      ],
      settings,
    );
    expect(distinct.sameArtistConflict).toBe(false);
    expect(distinct.sharedSlots.some((s) => s.start_minute === 10 * 60 && s.available)).toBe(true);

    // Two items both fixed to artistB -> sameArtistConflict flagged and simultaneous slots blocked
    const sameArtist = await computeBulkDaySlots(
      db,
      [
        { itemId: "s1", date: bulkDate, durationMinutes: 60, localityId, categorySlug: "mandala", eligibility: "standard", artistId: artistBId },
        { itemId: "s2", date: bulkDate, durationMinutes: 60, localityId, categorySlug: "mandala", eligibility: "standard", artistId: artistBId },
      ],
      settings,
    );
    expect(sameArtist.sameArtistConflict).toBe(true);
    expect(sameArtist.sharedSlots.every((s) => !s.available)).toBe(true);
  });

  it("rejects overlapping same-artist slots, books sequentially or across distinct artists, captures group payment and supports per-booking refund", async () => {
    const cid = await customerId({ name: "Bulk Priya", phone: "+919876543299" });

    // Reject two items pinned to Artist B at simultaneous time
    await expect(
      createBulkBooking(
        {
          items: [
            { itemId: "c1", designSlug: "artist-b-design", options: {}, specialRequirements: "" },
            { itemId: "c2", designSlug: "artist-b-design", options: {}, specialRequirements: "" },
          ],
          address: { line: "Flat 10, Test Street", localityId, city: "Hyderabad", landmark: "", instructions: "" },
          date: bulkDate,
          startMinute: 10 * 60,
          acceptPolicy: true,
        },
        "idem-blk-fail-0000001",
        cid,
      ),
    ).rejects.toMatchObject({ code: "slot_taken" });

    // Book platform design (will assign Only Artist) + Artist B design at simultaneous 10:00 AM
    const blk = await createBulkBooking(
      {
        items: [
          { itemId: "ok1", designSlug: "test-design", options: { people: 1 }, specialRequirements: "Hand mandala" },
          { itemId: "ok2", designSlug: "artist-b-design", options: { people: 1 }, specialRequirements: "Bridal hand" },
        ],
        couponCode: "BULK10",
        address: { line: "Flat 10, Test Street", localityId, city: "Hyderabad", landmark: "", instructions: "" },
        date: bulkDate,
        startMinute: 10 * 60,
        acceptPolicy: true,
      },
      "idem-blk-succ-0000001",
      cid,
    );

    expect(blk.groupCode).toMatch(/^BLK-/);
    expect(blk.bookings).toHaveLength(2);

    const db = await getDb();
    const b0 = await getBookingById(blk.bookings[0].id, db);
    const b1 = await getBookingById(blk.bookings[1].id, db);
    expect(b0!.artist_id).not.toBe(b1!.artist_id);
    expect([b0!.artist_id, b1!.artist_id]).toContain(artistBId);

    // Paying an individual child booking inside a bulk group is blocked
    await expect(createPaymentOrder(blk.bookings[0].token)).rejects.toMatchObject({ code: "invalid" });

    // Idempotent replay returns same groupToken without duplicating rows
    const replay = await createBulkBooking(
      {
        items: [
          { itemId: "ok1", designSlug: "test-design", options: { people: 1 }, specialRequirements: "Hand mandala" },
          { itemId: "ok2", designSlug: "artist-b-design", options: { people: 1 }, specialRequirements: "Bridal hand" },
        ],
        couponCode: "BULK10",
        address: { line: "Flat 10, Test Street", localityId, city: "Hyderabad", landmark: "", instructions: "" },
        date: bulkDate,
        startMinute: 10 * 60,
        acceptPolicy: true,
      },
      "idem-blk-succ-0000001",
      cid,
    );
    expect(replay.groupToken).toBe(blk.groupToken);

    // Single combined group payment captures & moves both bookings to awaiting_artist_confirmation
    const order = await createPaymentOrder({ groupToken: blk.groupToken });
    expect(order.amount).toBe(blk.advance_paise);

    await verifyCheckout({
      groupToken: blk.groupToken,
      ...mockCompletePayment(order.orderId, order.amount, "success"),
    });

    // Coupon usage counted exactly once for the whole bulk order
    const usedRow = await db.query<{ used_count: number }>(`SELECT used_count FROM coupons WHERE code = 'BULK10'`);
    expect(usedRow[0].used_count).toBe(1);

    const groupView = await getBookingGroupByToken(blk.groupToken);
    expect(groupView).not.toBeNull();
    expect(groupView!.paid_paise).toBe(blk.advance_paise);
    for (const child of groupView!.bookings) {
      expect(child.status).toBe("awaiting_artist_confirmation");
      expect(child.group_code).toBe(blk.groupCode);
    }

    // Cancel ONLY the first child booking -> refunds proportional share, keeps second child active
    const targetChild0 = groupView!.bookings[0];
    const targetChild1 = groupView!.bookings[1];
    const cancelledChild = await cancelWithRefund(
      targetChild0.id,
      targetChild0.advance_paise,
      { type: "customer" },
      "Changed mind for guest",
    );
    expect(cancelledChild.refunded).toBe(targetChild0.advance_paise);

    const afterGroup = await getBookingGroupByToken(blk.groupToken);
    expect(afterGroup!.bookings.map((b) => b.id)).toEqual([targetChild0.id, targetChild1.id]);
    expect(afterGroup!.bookings[0].status).toBe("refunded");
    expect(afterGroup!.bookings[1].status).toBe("awaiting_artist_confirmation");

    // Completing the remaining child credits the artist's ledger with its bulk advance share
    const child1 = afterGroup!.bookings[1];
    await db.tx(async (q) => {
      await transitionBooking(q, child1.id, "confirmed", { type: "artist", id: child1.artist_id });
      await transitionBooking(q, child1.id, "in_progress", { type: "artist", id: child1.artist_id });
      await transitionBooking(q, child1.id, "completed", { type: "artist", id: child1.artist_id });
    });
    const ledgerRows = await db.query<{ advance_paise: number; gross_paise: number }>(
      `SELECT advance_paise, gross_paise FROM artist_ledger WHERE booking_id = $1 AND kind = 'booking'`,
      [child1.id],
    );
    expect(ledgerRows).toHaveLength(1);
    expect(ledgerRows[0].gross_paise).toBe(child1.total_paise);
    expect(ledgerRows[0].advance_paise).toBe(child1.advance_paise);
  });

  it("books same artist sequentially and captures bulk payment via Razorpay webhook", async () => {
    const db = await getDb();
    const cid = await customerId({ name: "Webhook Bulk Meera", phone: "+919876543288" });
    const seqDate = addDays(bulkDate, 2);

    const seqBlk = await createBulkBooking(
      {
        items: [
          { itemId: "sq1", designSlug: "artist-b-design", options: { people: 1 }, specialRequirements: "", date: seqDate, startMinute: 10 * 60 },
          { itemId: "sq2", designSlug: "artist-b-design", options: { people: 1 }, specialRequirements: "", date: seqDate, startMinute: 13 * 60 },
        ],
        address: { line: "Flat 11, Test Street", localityId, city: "Hyderabad", landmark: "", instructions: "" },
        date: seqDate,
        acceptPolicy: true,
      },
      "idem-blk-seq-00000001",
      cid,
    );
    expect(seqBlk.bookings).toHaveLength(2);

    await db.query(
      `INSERT INTO payments(booking_group_id, provider, provider_order_id, amount_paise, status)
       VALUES ($1, 'razorpay', 'order_rzp_blk_wh_1', $2, 'created')`,
      [seqBlk.groupId, seqBlk.advance_paise],
    );

    vi.stubEnv("PAYMENT_PROVIDER", "razorpay");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_blk");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "rzp_secret_blk");
    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "whsec_blk_test");

    try {
      const payload = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_rzp_blk_wh_1",
              order_id: "order_rzp_blk_wh_1",
              amount: seqBlk.advance_paise,
              currency: "INR",
              status: "captured",
              method: "upi",
            },
          },
        },
      });
      const sig = crypto.createHmac("sha256", "whsec_blk_test").update(payload).digest("hex");
      const whRes = await handleRazorpayWebhook(payload, sig, "evt_rzp_blk_1");
      expect(whRes).toEqual({ duplicate: false });

      const gv = await getBookingGroupByToken(seqBlk.groupToken);
      expect(gv!.paid_paise).toBe(seqBlk.advance_paise);
      expect(gv!.bookings.every((c) => c.status === "awaiting_artist_confirmation")).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("applies and removes coupons on pending single and bulk bookings and updates payment order amount", async () => {
    const cid = await customerId({ name: "Coupon User", phone: "+919876543288" });

    // Single booking without coupon -> apply BULK10 -> remove -> reject invalid
    const single = await createBooking(
      request({ date: addDays(bulkDate, 3), startMinute: 16 * 60, options: { people: 2 } }),
      "idem-coupon-single-0001",
      cid,
    );
    const appliedSingle = await applyCouponToPendingOrder({ bookingToken: single.token, couponCode: "bulk10" });
    expect(appliedSingle.couponCode).toBe("BULK10");
    expect(appliedSingle.discount_paise).toBeGreaterThan(0);
    expect(appliedSingle.advance_paise).toBeLessThan(single.advance_paise);

    const singleView = await getBookingByToken(single.token);
    expect(singleView!.coupon_code).toBe("BULK10");
    expect(singleView!.discount_paise).toBe(appliedSingle.discount_paise);

    const removedSingle = await applyCouponToPendingOrder({ bookingToken: single.token, couponCode: "" });
    expect(removedSingle.couponCode).toBeNull();
    expect(removedSingle.discount_paise).toBe(0);
    expect(removedSingle.advance_paise).toBe(single.advance_paise);

    await expect(
      applyCouponToPendingOrder({ bookingToken: single.token, couponCode: "NOPE999" }),
    ).rejects.toMatchObject({ code: "invalid" });

    // Bulk booking without coupon -> apply BULK10 -> createPaymentOrder uses discounted advance
    const blk = await createBulkBooking(
      {
        items: [
          { itemId: "cp1", designSlug: "test-design", options: { people: 1 }, specialRequirements: "" },
          { itemId: "cp2", designSlug: "artist-b-design", options: { people: 1 }, specialRequirements: "" },
        ],
        address: { line: "Flat 11, Test Street", localityId, city: "Hyderabad", landmark: "", instructions: "" },
        date: addDays(bulkDate, 5),
        startMinute: 10 * 60,
        acceptPolicy: true,
      },
      "idem-coupon-blk-000001",
      cid,
    );

    const appliedBlk = await applyCouponToPendingOrder({ groupToken: blk.groupToken, couponCode: "BULK10" });
    expect(appliedBlk.couponCode).toBe("BULK10");
    expect(appliedBlk.discount_paise).toBeGreaterThan(0);
    expect(appliedBlk.advance_paise).toBeLessThan(blk.advance_paise);

    const blkView = await getBookingGroupByToken(blk.groupToken);
    expect(blkView!.coupon_code).toBe("BULK10");
    expect(blkView!.advance_paise).toBe(appliedBlk.advance_paise);

    const order = await createPaymentOrder({ groupToken: blk.groupToken });
    expect(order.amount).toBe(appliedBlk.advance_paise);
  });

  it("expires a bulk group's payment only once every booking in the group has expired (single-statement sweep)", async () => {
    const cid = await customerId({ name: "Expiry Group", phone: "+919876543288" });
    const blk = await createBulkBooking(
      {
        items: [
          { itemId: "x1", designSlug: "test-design", options: { people: 1 }, specialRequirements: "" },
          { itemId: "x2", designSlug: "artist-b-design", options: { people: 1 }, specialRequirements: "" },
        ],
        address: { line: "Flat 11, Test Street", localityId, city: "Hyderabad", landmark: "", instructions: "" },
        date: bulkDate,
        startMinute: 16 * 60,
        acceptPolicy: true,
      },
      "idem-blk-expiry-000001",
      cid,
    );
    await createPaymentOrder({ groupToken: blk.groupToken });
    const db = await getDb();
    const groupPayment = async () =>
      (await db.query<{ status: string }>(`SELECT status FROM payments WHERE booking_group_id = (SELECT group_id FROM bookings WHERE id = $1) ORDER BY created_at DESC LIMIT 1`, [blk.bookings[0].id]))[0]?.status;
    expect(await groupPayment()).toBe("created");

    // One child expires: the group payment stays open for the other.
    await db.query(`UPDATE bookings SET hold_expires_at = now() - interval '1 minute' WHERE id = $1`, [blk.bookings[0].id]);
    expect(await expireStaleHolds(db)).toBe(1);
    expect(await groupPayment()).toBe("created");

    // Last child expires: the group payment is failed in the same statement.
    await db.query(`UPDATE bookings SET hold_expires_at = now() - interval '1 minute' WHERE id = $1`, [blk.bookings[1].id]);
    expect(await expireStaleHolds(db)).toBe(1);
    expect(await groupPayment()).toBe("failed");

    const history = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM booking_status_history WHERE booking_id = ANY($1::uuid[]) AND to_status = 'expired'`,
      [blk.bookings.map((b) => b.id)],
    );
    expect(history[0].n).toBe(2);
    expect(await expireStaleHolds(db)).toBe(0);
  });
});
