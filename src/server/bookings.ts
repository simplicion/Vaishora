import "server-only";
import crypto from "node:crypto";
import { getDb, Queryable } from "./db";
import { getSettings, BusinessSettings } from "./settings";
import { Design, getDesignBySlug, listCategoryBundleRules, listCategoryPlacementRates, listPricingRules } from "./catalog";
import { assignDistinctArtists, computeDaySlots, expireStaleHolds, type AssignmentRequestItem } from "./availability";
import { bookingCode, sha256 } from "./crypto";
import { appSecret } from "./env";
import { computeQuote, FULL_PAYMENT_DISCOUNT_PERCENT, PaymentMode, Quote, QuoteCoupon, QuoteError, QuoteLine, QuoteOptions } from "@/lib/pricing";
import { assertTransition, BookingStatus } from "@/lib/booking-status";
import type { BookingRequest, BulkBookingRequest } from "@/lib/schemas";
import { istToUtc } from "@/lib/time";
import { recordBookingEarning } from "./ledger";
import { queueEmail } from "./email";
import { addressLine, createAddress, getAddress } from "./customer-addresses";
import { formatIstDate, formatIstTime } from "@/lib/time";

export class BookingError extends Error {
  constructor(message: string, public code: "slot_taken" | "invalid" | "not_found" | "unavailable" = "invalid", public status = 400) {
    super(message);
  }
}

/** The customer's private link token is derived from the booking id, never stored in clear. */
export function bookingAccessToken(bookingId: string) {
  return crypto.createHmac("sha256", appSecret()).update(`booking:${bookingId}`).digest("base64url");
}

/** Private link token for a bulk booking group (`booking_groups`). */
export function bookingGroupAccessToken(groupId: string) {
  return crypto.createHmac("sha256", appSecret()).update(`booking-group:${groupId}`).digest("base64url");
}

export async function findCoupon(q: Queryable, code: string | undefined): Promise<QuoteCoupon | null> {
  const normalized = code?.trim().toUpperCase();
  if (!normalized) return null;
  const rows = await q.query<QuoteCoupon>(
    `SELECT id, code, kind, value, min_order_paise, max_discount_paise FROM coupons
     WHERE code = $1 AND active AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at > now())
       AND (usage_limit IS NULL OR used_count < usage_limit)`,
    [normalized],
  );
  return rows[0] ?? null;
}

export async function quoteForDesign(q: Queryable, slug: string, options: QuoteOptions, couponCode?: string) {
  const design = await getDesignBySlug(slug, q);
  if (!design || design.status === "draft" || design.review_status !== "approved") throw new BookingError("This design is not available.", "not_found", 404);
  if (design.artist_id) {
    const owner = (await q.query<{ id: string; status: string; is_published: boolean }>(`SELECT id, status, is_published FROM artists WHERE id = $1`, [design.artist_id]))[0];
    if (!owner || owner.status !== "active") throw new BookingError("This artist is not taking bookings right now.", "unavailable", 409);
    if (!owner.is_published) throw new BookingError("This artist is not currently taking bookings.", "unavailable", 409);
    if (design.status !== "active") throw new BookingError("This design is not available for booking right now.", "unavailable", 409);
  }
  if (design.status === "unavailable") throw new BookingError("This design is temporarily unavailable for booking.", "unavailable", 409);
  const [rules, placementRates, bundleRules, settings, coupon] = await Promise.all([
    listPricingRules({}, q),
    listCategoryPlacementRates({ categorySlug: design.category_slug }, q),
    listCategoryBundleRules({ categorySlug: design.category_slug }, q),
    getSettings(q),
    findCoupon(q, couponCode),
  ]);
  try {
    const quote = computeQuote(design, rules, settings, options, coupon, couponCode, { rates: placementRates, bundles: bundleRules });
    return { design, quote, settings, coupon: quote.coupon?.applied ? coupon : null };
  } catch (e) {
    if (e instanceof QuoteError) throw new BookingError(e.message);
    throw e;
  }
}

/** Allocates an integer amount across items proportionally, putting rounding remainder on the last active weight. */
function allocateProportionally(total: number, weights: number[]): number[] {
  const n = weights.length;
  const out = new Array<number>(n).fill(0);
  if (n === 0 || total <= 0) return out;
  const sum = weights.reduce((a, b) => a + Math.max(0, b), 0);
  if (sum <= 0) {
    out[0] = total;
    return out;
  }
  let assigned = 0;
  let lastPositive = 0;
  for (let i = 0; i < n; i++) {
    if (weights[i] > 0) lastPositive = i;
  }
  for (let i = 0; i < n; i++) {
    if (i === lastPositive) continue;
    const share = Math.floor((total * Math.max(0, weights[i])) / sum);
    out[i] = share;
    assigned += share;
  }
  out[lastPositive] = total - assigned;
  return out;
}

export interface BulkItemQuoteResult {
  itemId: string;
  design: Design;
  quote: Quote;
}

export interface BulkQuoteResult {
  items: BulkItemQuoteResult[];
  subtotal_paise: number;
  discount_paise: number;
  fee_paise: number;
  tax_paise: number;
  total_paise: number;
  advance_paise: number;
  balance_paise: number;
  total_duration_minutes: number;
  coupon: Quote["coupon"] | null;
  couponRow: QuoteCoupon | null;
  settings: BusinessSettings;
}

export async function quoteForBulk(
  q: Queryable,
  items: Array<{ itemId: string; designSlug: string; options: QuoteOptions }>,
  couponCode?: string,
  paymentMode: PaymentMode = "advance",
): Promise<BulkQuoteResult> {
  if (!items.length) throw new BookingError("Add at least one design to your cart.", "invalid", 400);
  const [settings, coupon] = await Promise.all([getSettings(q), findCoupon(q, couponCode)]);

  const rawItems = await Promise.all(
    items.map(async (item) => {
      const res = await quoteForDesign(q, item.designSlug, item.options);
      const baseLines = res.quote.lines.filter((l) => l.kind !== "fee" && l.kind !== "tax" && l.kind !== "discount");
      const subtotal = baseLines.reduce((s, l) => s + l.amount_paise, 0);
      return { itemId: item.itemId, design: res.design, baseQuote: res.quote, baseLines, subtotal };
    }),
  );

  const groupSubtotal = rawItems.reduce((s, r) => s + r.subtotal, 0);

  let couponDiscount = 0;
  let couponResult: Quote["coupon"] | null = null;
  if (couponCode) {
    if (!coupon) couponResult = { code: couponCode, applied: false, message: "This code is not valid or has expired." };
    else if (groupSubtotal < coupon.min_order_paise) {
      couponResult = { code: coupon.code, applied: false, message: `Valid on orders of ₹${coupon.min_order_paise / 100} or more.` };
    } else {
      couponDiscount = coupon.kind === "percent" ? Math.round((groupSubtotal * coupon.value) / 100) : coupon.value;
      if (coupon.max_discount_paise != null) couponDiscount = Math.min(couponDiscount, coupon.max_discount_paise);
      couponDiscount = Math.min(Math.round(couponDiscount / 100) * 100, groupSubtotal);
      couponResult = { code: coupon.code, applied: true, message: "Code applied." };
    }
  }

  let fullDiscount = 0;
  if (paymentMode === "full") {
    const afterCoupon = Math.max(0, groupSubtotal - couponDiscount);
    fullDiscount = Math.min(Math.round(((afterCoupon * FULL_PAYMENT_DISCOUNT_PERCENT) / 100) / 100) * 100, afterCoupon);
  }
  const groupDiscount = couponDiscount + fullDiscount;

  const groupFee = settings.platform_fee_paise;
  const groupTaxable = groupSubtotal - groupDiscount + groupFee;
  const groupTax = settings.gst_enabled ? Math.round((groupTaxable * settings.gst_rate_bp) / 10_000) : 0;
  const groupTotal = groupTaxable + groupTax;

  const pct = Math.min(100, Math.max(0, settings.advance_percent));
  let groupAdvance = paymentMode === "full" ? groupTotal : Math.ceil((groupTotal * pct) / 100 / 100) * 100;
  groupAdvance = Math.min(groupTotal, Math.max(groupAdvance, groupTotal > 0 ? 100 : 0));

  const subtotals = rawItems.map((r) => r.subtotal);
  const itemCouponDiscounts = allocateProportionally(couponDiscount, subtotals);
  const itemFullDiscounts = allocateProportionally(fullDiscount, subtotals);
  const itemDiscounts = rawItems.map((_, i) => itemCouponDiscounts[i] + itemFullDiscounts[i]);
  const itemFees = rawItems.map((_, i) => (i === 0 ? groupFee : 0));
  const itemTaxables = rawItems.map((r, i) => r.subtotal - itemDiscounts[i] + itemFees[i]);
  const itemTaxes = allocateProportionally(groupTax, itemTaxables);
  const itemTotals = rawItems.map((_, i) => itemTaxables[i] + itemTaxes[i]);
  const itemAdvances = allocateProportionally(groupAdvance, itemTotals);

  const builtItems: BulkItemQuoteResult[] = rawItems.map((r, i) => {
    const lines: QuoteLine[] = [...r.baseLines];
    if (itemCouponDiscounts[i] > 0 && couponResult?.applied) {
      lines.push({ kind: "discount", code: couponResult.code, label: `Discount (${couponResult.code})`, quantity: 1, amount_paise: -itemCouponDiscounts[i] });
    }
    if (itemFullDiscounts[i] > 0) {
      lines.push({
        kind: "discount",
        code: "full_online_5",
        label: `Full online payment (${FULL_PAYMENT_DISCOUNT_PERCENT}% instant discount)`,
        quantity: 1,
        amount_paise: -itemFullDiscounts[i],
      });
    }
    if (itemFees[i] > 0) {
      lines.push({ kind: "fee", code: "platform_fee", label: "Booking fee", quantity: 1, amount_paise: itemFees[i] });
    }
    if (itemTaxes[i] > 0) {
      lines.push({ kind: "tax", code: "gst", label: `GST (${settings.gst_rate_bp / 100}%)`, quantity: 1, amount_paise: itemTaxes[i] });
    }
    const total = itemTotals[i];
    const advance = Math.min(total, itemAdvances[i]);
    return {
      itemId: r.itemId,
      design: r.design,
      quote: {
        ...r.baseQuote,
        lines,
        subtotal_paise: r.subtotal,
        discount_paise: itemDiscounts[i],
        fee_paise: itemFees[i],
        tax_paise: itemTaxes[i],
        total_paise: total,
        advance_paise: advance,
        balance_paise: total - advance,
        coupon: couponResult,
      },
    };
  });

  const totalDuration = builtItems.reduce((s, x) => s + x.quote.duration_minutes, 0);
  return {
    items: builtItems,
    subtotal_paise: groupSubtotal,
    discount_paise: groupDiscount,
    fee_paise: groupFee,
    tax_paise: groupTax,
    total_paise: groupTotal,
    advance_paise: groupAdvance,
    balance_paise: groupTotal - groupAdvance,
    total_duration_minutes: totalDuration,
    coupon: couponResult,
    couponRow: couponResult?.applied ? coupon : null,
    settings,
  };
}

export async function recordStatus(
  q: Queryable,
  bookingId: string,
  from: BookingStatus | null,
  to: BookingStatus,
  actor: { type: "system" | "customer" | "admin" | "artist" | "webhook"; id?: string | null },
  note = "",
) {
  await q.query(
    `INSERT INTO booking_status_history(booking_id, from_status, to_status, actor_type, actor_id, note) VALUES ($1, $2, $3, $4, $5, $6)`,
    [bookingId, from, to, actor.type, actor.id ?? null, note],
  );
}

/** Move a booking to a new status inside a transaction, enforcing the state machine. */
export async function transitionBooking(
  q: Queryable,
  bookingId: string,
  to: BookingStatus,
  actor: { type: "system" | "customer" | "admin" | "artist" | "webhook"; id?: string | null },
  note = "",
  patch: { artist_id?: string | null } = {},
) {
  const rows = await q.query<{ status: BookingStatus }>(`SELECT status FROM bookings WHERE id = $1 FOR UPDATE`, [bookingId]);
  if (!rows[0]) throw new BookingError("Booking not found", "not_found", 404);
  const from = rows[0].status;
  if (from === to && patch.artist_id === undefined) return from;
  if (from !== to) assertTransition(from, to);
  const sets = ["status = $2", "updated_at = now()"];
  const params: unknown[] = [bookingId, to];
  if (patch.artist_id !== undefined) {
    params.push(patch.artist_id);
    sets.push(`artist_id = $${params.length}`);
  }
  if (to !== "pending_payment") sets.push("hold_expires_at = NULL");
  await q.query(`UPDATE bookings SET ${sets.join(", ")} WHERE id = $1`, params);
  await recordStatus(q, bookingId, from, to, actor, note);
  // Same transaction: a completed booking always credits the artist exactly once.
  if (to === "completed") await recordBookingEarning(q, bookingId);
  if (to === "awaiting_artist_confirmation") await notifyArtistOfRequest(q, bookingId);
  return from;
}

/** Emails the assigned artist about a new booking request (sent after the response). */
async function notifyArtistOfRequest(q: Queryable, bookingId: string) {
  const r = (
    await q.query<{ email: string | null; artist_id: string; name: string; code: string; starts_at: string; design: string; locality: string }>(
      `SELECT a.email, a.id AS artist_id, a.name, b.code, b.starts_at, d.name AS design, l.name AS locality
       FROM bookings b JOIN artists a ON a.id = b.artist_id JOIN designs d ON d.id = b.design_id JOIN localities l ON l.id = b.locality_id
       WHERE b.id = $1`,
      [bookingId],
    )
  )[0];
  if (!r?.email) return;
  queueEmail({
    to: r.email,
    template: "artist_booking_request",
    artistId: r.artist_id,
    bookingId,
    subject: `New booking request ${r.code} — ${formatIstDate(r.starts_at)}`,
    heading: "You have a new booking request",
    paragraphs: [
      `${r.design} in ${r.locality} on ${formatIstDate(r.starts_at)} at ${formatIstTime(r.starts_at)} (IST). The customer has paid the advance.`,
      "Please accept or decline it from your artist portal as soon as possible.",
    ],
    cta: { label: "Respond now", path: "/artist-portal/orders" },
  });
}

export interface CreatedBooking {
  id: string;
  code: string;
  token: string;
  status: BookingStatus;
  advance_paise: number;
  total_paise: number;
  hold_expires_at: string;
}

export interface CreatedBulkBooking {
  groupId: string;
  groupCode: string;
  groupToken: string;
  advance_paise: number;
  total_paise: number;
  hold_expires_at: string;
  bookings: CreatedBooking[];
}

function isExclusionViolation(e: unknown) {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "23P01";
}

async function resolveAddressForBooking(q: Queryable, customerId: string, rawAddr: BookingRequest["address"]) {
  let address = rawAddr;
  if (address.id) {
    const saved = await getAddress(q, customerId, address.id);
    if (!saved) throw new BookingError("That saved address was not found. Please choose another.");
    address = {
      ...address,
      line: addressLine(saved),
      localityId: saved.locality_id,
      landmark: saved.landmark,
      instructions: address.instructions || saved.instructions,
      placeId: saved.place_id ?? undefined,
      lat: saved.lat,
      lng: saved.lng,
    };
  }
  const loc = await q.query<{ id: number; city: string }>(`SELECT id, city FROM localities WHERE id = $1 AND active`, [address.localityId]);
  if (!loc[0]) throw new BookingError("We do not serve this locality yet.");

  let addressId = address.id ?? null;
  if (!addressId && address.save && address.lat != null && address.lng != null && address.house && address.formatted) {
    await q.query("SAVEPOINT save_address");
    try {
      addressId = (
        await createAddress(q, customerId, {
          label: address.label || "Home",
          house: address.house,
          building: address.building ?? "",
          formatted_address: address.formatted,
          place_id: address.placeId ?? null,
          lat: address.lat,
          lng: address.lng,
          locality_id: address.localityId,
          landmark: address.landmark,
          instructions: address.instructions,
        })
      ).id;
      await q.query("RELEASE SAVEPOINT save_address");
    } catch (e) {
      await q.query("ROLLBACK TO SAVEPOINT save_address");
      console.warn("[booking] address not saved:", (e as Error).message);
    }
  }
  return { address, addressId, city: loc[0].city };
}

async function uniqueBookingCode(q: Queryable, table: "bookings" | "booking_groups", prefix = "VSH") {
  let code = bookingCode(prefix);
  for (let i = 0; i < 4; i++) {
    const clash = await q.query(`SELECT 1 FROM ${table} WHERE code = $1`, [code]);
    if (!clash.length) break;
    code = bookingCode(prefix);
  }
  return code;
}

async function insertBookingRecord(
  q: Queryable,
  params: {
    idempotencyKey: string | null;
    groupId: string | null;
    customerId: string;
    designId: string;
    artistId: string;
    date: string;
    startMinute: number;
    quote: Quote;
    address: BookingRequest["address"];
    addressId: string | null;
    city: string;
    specialRequirements: string;
    couponId: string | null;
    bufferMinutes: number;
    holdUntil: Date;
  },
): Promise<CreatedBooking> {
  const starts = istToUtc(params.date, params.startMinute);
  const ends = new Date(starts.getTime() + params.quote.duration_minutes * 60_000);
  const bufferMs = params.bufferMinutes * 60_000;
  const id = crypto.randomUUID();
  const token = bookingAccessToken(id);
  const code = await uniqueBookingCode(q, "bookings", "VSH");

  await q.query(
    `INSERT INTO bookings(id, code, access_token_hash, idempotency_key, group_id, customer_id, design_id, artist_id, status,
        starts_at, ends_at, block, duration_minutes, people_count, options, address_line, locality_id, city, landmark,
        instructions, special_requirements, subtotal_paise, discount_paise, fee_paise, tax_paise, total_paise,
        advance_paise, coupon_id, hold_expires_at, address_id, lat, lng, place_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending_payment',$9,$10,tstzrange($11,$12),$13,$14,$15::jsonb,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33)`,
    [
      id,
      code,
      sha256(token),
      params.idempotencyKey,
      params.groupId,
      params.customerId,
      params.designId,
      params.artistId,
      starts.toISOString(),
      ends.toISOString(),
      new Date(starts.getTime() - bufferMs).toISOString(),
      new Date(ends.getTime() + bufferMs).toISOString(),
      params.quote.duration_minutes,
      params.quote.options.people,
      JSON.stringify(params.quote.options),
      params.address.line,
      params.address.localityId,
      params.city,
      params.address.landmark,
      params.address.instructions,
      params.specialRequirements,
      params.quote.subtotal_paise,
      params.quote.discount_paise,
      params.quote.fee_paise,
      params.quote.tax_paise,
      params.quote.total_paise,
      params.quote.advance_paise,
      params.couponId,
      params.holdUntil.toISOString(),
      params.addressId,
      params.address.lat ?? null,
      params.address.lng ?? null,
      params.address.placeId ?? null,
    ],
  );
  await insertItems(q, id, params.quote);
  await recordStatus(q, id, null, "pending_payment", { type: "customer" }, "Booking created, awaiting advance payment");
  return {
    id,
    code,
    token,
    status: "pending_payment" as const,
    advance_paise: params.quote.advance_paise,
    total_paise: params.quote.total_paise,
    hold_expires_at: params.holdUntil.toISOString(),
  };
}

export async function createBooking(input: BookingRequest, idempotencyKey: string | null, customerId: string): Promise<CreatedBooking> {
  const db = await getDb();
  try {
    return await db.tx(async (q) => {
      // Serialise booking creation so availability checks and inserts cannot interleave.
      await q.query(`SELECT pg_advisory_xact_lock(hashtext('vaishora:booking'))`);

      if (idempotencyKey) {
        const existing = await q.query<CreatedBooking & { hold_expires_at: string }>(
          `SELECT id, code, status, advance_paise, total_paise, hold_expires_at FROM bookings WHERE idempotency_key = $1`,
          [idempotencyKey],
        );
        if (existing[0]) return { ...existing[0], token: bookingAccessToken(existing[0].id) };
      }

      await expireStaleHolds(q);
      const { design, quote, settings, coupon } = await quoteForDesign(q, input.designSlug, input.options, input.couponCode);
      if (input.couponCode && !quote.coupon?.applied) throw new BookingError(quote.coupon?.message ?? "Coupon is not valid.");

      const customer = await q.query<{ id: string }>(
        `SELECT id FROM customers WHERE id = $1 AND phone IS NOT NULL AND length(trim(phone)) >= 10 AND (profile_completed_at IS NOT NULL OR length(trim(name)) >= 2)`,
        [customerId],
      );
      if (!customer[0]) throw new BookingError("Please complete your details before booking.", "invalid", 409);

      const { address, addressId, city } = await resolveAddressForBooking(q, customerId, input.address);

      const day = await computeDaySlots(
        q,
        {
          date: input.date,
          durationMinutes: quote.duration_minutes,
          localityId: address.localityId,
          categorySlug: design.category_slug,
          eligibility: design.artist_eligibility,
          artistId: design.artist_id,
        },
        settings,
      );
      const free = day.free.get(input.startMinute);
      if (!free?.length) throw new BookingError("Sorry — that time was just taken. Please choose another slot.", "slot_taken", 409);

      // Prefer the artist with the lightest schedule that day.
      const load = await q.query<{ artist_id: string; n: number }>(
        `SELECT artist_id, count(*)::int AS n FROM bookings WHERE artist_id = ANY($1::uuid[]) AND ((starts_at AT TIME ZONE 'UTC') + interval '330 minutes')::date = $2::date
         AND status NOT IN ('cancelled', 'expired', 'refunded') GROUP BY artist_id`,
        [free, input.date],
      );
      const n = new Map(load.map((r) => [r.artist_id, r.n]));
      const artistId = [...free].sort((a, b) => (n.get(a) ?? 0) - (n.get(b) ?? 0))[0];
      const holdUntil = new Date(Date.now() + settings.hold_minutes * 60_000);

      return insertBookingRecord(q, {
        idempotencyKey,
        groupId: null,
        customerId: customer[0].id,
        designId: design.id,
        artistId,
        date: input.date,
        startMinute: input.startMinute,
        quote,
        address,
        addressId,
        city,
        specialRequirements: input.specialRequirements,
        couponId: coupon?.id ?? null,
        bufferMinutes: settings.buffer_minutes,
        holdUntil,
      });
    });
  } catch (e) {
    if (isExclusionViolation(e)) throw new BookingError("Sorry — that time was just taken. Please choose another slot.", "slot_taken", 409);
    throw e;
  }
}

export async function createBulkBooking(
  input: BulkBookingRequest,
  idempotencyKey: string | null,
  customerId: string,
): Promise<CreatedBulkBooking> {
  const db = await getDb();
  try {
    return await db.tx(async (q) => {
      await q.query(`SELECT pg_advisory_xact_lock(hashtext('vaishora:booking'))`);

      if (idempotencyKey) {
        const existingGroup = await q.query<{ id: string; code: string; advance_paise: number; total_paise: number }>(
          `SELECT id, code, advance_paise, total_paise FROM booking_groups WHERE idempotency_key = $1`,
          [idempotencyKey],
        );
        if (existingGroup[0]) {
          const children = await q.query<CreatedBooking & { hold_expires_at: string }>(
            `SELECT id, code, status, advance_paise, total_paise, hold_expires_at FROM bookings WHERE group_id = $1 ORDER BY starts_at, created_at, id`,
            [existingGroup[0].id],
          );
          return {
            groupId: existingGroup[0].id,
            groupCode: existingGroup[0].code,
            groupToken: bookingGroupAccessToken(existingGroup[0].id),
            advance_paise: existingGroup[0].advance_paise,
            total_paise: existingGroup[0].total_paise,
            hold_expires_at: children[0]?.hold_expires_at ?? new Date().toISOString(),
            bookings: children.map((c) => ({ ...c, token: bookingAccessToken(c.id) })),
          };
        }
      }

      await expireStaleHolds(q);

      const bulk = await quoteForBulk(
        q,
        input.items.map((it) => ({ itemId: it.itemId, designSlug: it.designSlug, options: it.options })),
        input.couponCode,
        input.paymentMode ?? "advance",
      );
      if (input.couponCode && !bulk.coupon?.applied) {
        throw new BookingError(bulk.coupon?.message ?? "Coupon is not valid.");
      }

      const customer = await q.query<{ id: string }>(
        `SELECT id FROM customers WHERE id = $1 AND phone IS NOT NULL AND length(trim(phone)) >= 10 AND (profile_completed_at IS NOT NULL OR length(trim(name)) >= 2)`,
        [customerId],
      );
      if (!customer[0]) throw new BookingError("Please complete your details before booking.", "invalid", 409);

      const { address, addressId, city } = await resolveAddressForBooking(q, customerId, input.address);
      const bufferMs = bulk.settings.buffer_minutes * 60_000;

      const resolvedItems = input.items.map((rawItem, idx) => {
        const itemDate = rawItem.date ?? input.date;
        const itemMinute = rawItem.startMinute ?? input.startMinute;
        if (itemMinute == null) {
          throw new BookingError(`Choose a time for ${bulk.items[idx].design.name}.`, "invalid", 400);
        }
        return {
          raw: rawItem,
          quoted: bulk.items[idx],
          date: itemDate,
          startMinute: itemMinute,
        };
      });

      const assignmentReqs: AssignmentRequestItem[] = [];
      const allCandidateArtists = new Set<string>();
      const involvedDates = new Set<string>();

      for (const it of resolvedItems) {
        involvedDates.add(it.date);
        const day = await computeDaySlots(
          q,
          {
            date: it.date,
            durationMinutes: it.quoted.quote.duration_minutes,
            localityId: address.localityId,
            categorySlug: it.quoted.design.category_slug,
            eligibility: it.quoted.design.artist_eligibility,
            artistId: it.quoted.design.artist_id,
          },
          bulk.settings,
        );
        const free = day.free.get(it.startMinute);
        if (!free?.length) {
          throw new BookingError(
            `Sorry — the selected time for ${it.quoted.design.name} is no longer available. Please choose another slot.`,
            "slot_taken",
            409,
          );
        }
        for (const aId of free) allCandidateArtists.add(aId);
        const start = istToUtc(it.date, it.startMinute);
        const end = new Date(start.getTime() + it.quoted.quote.duration_minutes * 60_000);
        assignmentReqs.push({
          key: it.raw.itemId,
          date: it.date,
          blockLoMs: start.getTime() - bufferMs,
          blockHiMs: end.getTime() + bufferMs,
          candidates: free,
          limits: day.limits,
        });
      }

      const loadByArtistAndDate = new Map<string, number>();
      if (allCandidateArtists.size > 0 && involvedDates.size > 0) {
        const loadRows = await q.query<{ artist_id: string; d: string; n: number }>(
          `SELECT artist_id, to_char(((starts_at AT TIME ZONE 'UTC') + interval '330 minutes')::date, 'YYYY-MM-DD') AS d, count(*)::int AS n
           FROM bookings
           WHERE artist_id = ANY($1::uuid[])
             AND to_char(((starts_at AT TIME ZONE 'UTC') + interval '330 minutes')::date, 'YYYY-MM-DD') = ANY($2::text[])
             AND status NOT IN ('cancelled', 'expired', 'refunded')
           GROUP BY artist_id, d`,
          [[...allCandidateArtists], [...involvedDates]],
        );
        for (const r of loadRows) loadByArtistAndDate.set(`${r.artist_id}|${r.d}`, r.n);
      }

      const assigned = assignDistinctArtists(assignmentReqs, loadByArtistAndDate);
      if (!assigned) {
        throw new BookingError(
          "Those designs need separate time slots because no combination of free artists is available at the exact same time.",
          "slot_taken",
          409,
        );
      }

      const groupId = crypto.randomUUID();
      const groupToken = bookingGroupAccessToken(groupId);
      const groupCode = await uniqueBookingCode(q, "booking_groups", "BLK");
      const holdUntil = new Date(Date.now() + bulk.settings.hold_minutes * 60_000);

      await q.query(
        `INSERT INTO booking_groups(id, code, access_token_hash, idempotency_key, customer_id, coupon_id,
            subtotal_paise, discount_paise, fee_paise, tax_paise, total_paise, advance_paise)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          groupId,
          groupCode,
          sha256(groupToken),
          idempotencyKey,
          customer[0].id,
          bulk.couponRow?.id ?? null,
          bulk.subtotal_paise,
          bulk.discount_paise,
          bulk.fee_paise,
          bulk.tax_paise,
          bulk.total_paise,
          bulk.advance_paise,
        ],
      );

      const createdBookings: CreatedBooking[] = [];
      for (const it of resolvedItems) {
        const artistId = assigned.get(it.raw.itemId);
        if (!artistId) throw new BookingError("Could not assign an artist for one of the designs.", "slot_taken", 409);
        const created = await insertBookingRecord(q, {
          idempotencyKey: null,
          groupId,
          customerId: customer[0].id,
          designId: it.quoted.design.id,
          artistId,
          date: it.date,
          startMinute: it.startMinute,
          quote: it.quoted.quote,
          address,
          addressId,
          city,
          specialRequirements: it.raw.specialRequirements ?? "",
          couponId: bulk.couponRow?.id ?? null,
          bufferMinutes: bulk.settings.buffer_minutes,
          holdUntil,
        });
        createdBookings.push(created);
      }

      return {
        groupId,
        groupCode,
        groupToken,
        advance_paise: bulk.advance_paise,
        total_paise: bulk.total_paise,
        hold_expires_at: holdUntil.toISOString(),
        bookings: createdBookings,
      };
    });
  } catch (e) {
    if (isExclusionViolation(e)) throw new BookingError("Sorry — one of the selected slots was just taken. Please choose another time.", "slot_taken", 409);
    throw e;
  }
}

/** All line items in one INSERT (was one round trip per line during checkout). */
async function insertItems(q: Queryable, bookingId: string, quote: Quote) {
  if (!quote.lines.length) return;
  const L = quote.lines;
  await q.query(
    `INSERT INTO booking_items(booking_id, kind, code, label, quantity, amount_paise, sort)
     SELECT $1, kind, code, label, quantity, amount_paise, sort
     FROM unnest($2::text[], $3::text[], $4::text[], $5::int[], $6::int[], $7::int[]) AS t(kind, code, label, quantity, amount_paise, sort)`,
    [bookingId, L.map((l) => l.kind), L.map((l) => l.code), L.map((l) => l.label), L.map((l) => l.quantity), L.map((l) => l.amount_paise), L.map((_, i) => i)],
  );
}

export interface BookingView {
  id: string;
  code: string;
  group_id: string | null;
  group_code: string | null;
  status: BookingStatus;
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
  people_count: number;
  options: Record<string, unknown>;
  address_line: string;
  locality: string;
  city: string;
  landmark: string;
  instructions: string;
  special_requirements: string;
  subtotal_paise: number;
  discount_paise: number;
  fee_paise: number;
  tax_paise: number;
  total_paise: number;
  advance_paise: number;
  hold_expires_at: string | null;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  design_id: string;
  design_slug: string;
  design_name: string;
  design_region: string;
  design_assets: Record<string, string>;
  design_photo: string | null;
  artist_id: string | null;
  artist_name: string | null;
  artist_phone: string | null;
  paid_paise: number;
  refunded_paise: number;
  items: { kind: string; label: string; amount_paise: number }[];
  has_review: boolean;
  coupon_code: string | null;
}

const VIEW_SELECT = `
  SELECT b.id, b.code, b.group_id, bg.code AS group_code, b.status, b.starts_at, b.ends_at, b.duration_minutes, b.people_count, b.options, b.address_line,
         l.name AS locality, b.city, b.landmark, b.instructions, b.special_requirements, b.subtotal_paise, b.discount_paise,
         b.fee_paise, b.tax_paise, b.total_paise, b.advance_paise, b.hold_expires_at, b.created_at,
         c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email,
         b.design_id, d.slug AS design_slug, d.name AS design_name, d.region AS design_region,
         COALESCE((SELECT jsonb_object_agg(a.kind, a.url) FROM design_assets a WHERE a.design_id = d.id), '{}'::jsonb) AS design_assets,
         (SELECT p.url FROM design_photos p WHERE p.design_id = d.id ORDER BY p.sort LIMIT 1) AS design_photo,
         b.artist_id, ar.name AS artist_name, ar.phone AS artist_phone,
         COALESCE(
           NULLIF((SELECT sum(p.amount_paise) FROM payments p WHERE p.booking_id = b.id AND p.status IN ('captured', 'refunded', 'partially_refunded')), 0),
           CASE WHEN b.group_id IS NOT NULL AND EXISTS (
             SELECT 1 FROM payments gp WHERE gp.booking_group_id = b.group_id AND gp.status IN ('captured', 'refunded', 'partially_refunded')
           ) THEN b.advance_paise ELSE 0 END
         )::int AS paid_paise,
         COALESCE((SELECT sum(r.amount_paise) FROM refunds r WHERE r.booking_id = b.id AND r.status <> 'failed'), 0)::int AS refunded_paise,
         COALESCE((SELECT jsonb_agg(jsonb_build_object('kind', i.kind, 'label', i.label, 'amount_paise', i.amount_paise) ORDER BY i.sort) FROM booking_items i WHERE i.booking_id = b.id), '[]'::jsonb) AS items,
         EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review,
         cp.code AS coupon_code
  FROM bookings b
  JOIN customers c ON c.id = b.customer_id
  JOIN designs d ON d.id = b.design_id
  JOIN localities l ON l.id = b.locality_id
  LEFT JOIN booking_groups bg ON bg.id = b.group_id
  LEFT JOIN artists ar ON ar.id = b.artist_id
  LEFT JOIN coupons cp ON cp.id = b.coupon_id`;

export async function getBookingByToken(token: string, q?: Queryable): Promise<BookingView | null> {
  const db = q ?? (await getDb());
  if (!token || token.length < 20) return null;
  const rows = await db.query<BookingView>(`${VIEW_SELECT} WHERE b.access_token_hash = $1`, [sha256(token)]);
  return rows[0] ?? null;
}

export async function getBookingById(id: string, q?: Queryable): Promise<BookingView | null> {
  const db = q ?? (await getDb());
  const rows = await db.query<BookingView>(`${VIEW_SELECT} WHERE b.id = $1`, [id]);
  return rows[0] ?? null;
}

export interface BulkGroupView {
  id: string;
  code: string;
  subtotal_paise: number;
  discount_paise: number;
  fee_paise: number;
  tax_paise: number;
  total_paise: number;
  advance_paise: number;
  paid_paise: number;
  hold_expires_at: string | null;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  coupon_code: string | null;
  bookings: Array<BookingView & { token: string }>;
}

export async function getBookingGroupByToken(token: string, q?: Queryable): Promise<BulkGroupView | null> {
  const db = q ?? (await getDb());
  if (!token || token.length < 20) return null;
  const grpRows = await db.query<{
    id: string;
    code: string;
    subtotal_paise: number;
    discount_paise: number;
    fee_paise: number;
    tax_paise: number;
    total_paise: number;
    advance_paise: number;
    created_at: string;
    customer_name: string;
    customer_phone: string;
    customer_email: string | null;
    paid_paise: number;
    coupon_code: string | null;
  }>(
    `SELECT g.id, g.code, g.subtotal_paise, g.discount_paise, g.fee_paise, g.tax_paise, g.total_paise, g.advance_paise, g.created_at,
            c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email,
            COALESCE((SELECT sum(p.amount_paise) FROM payments p WHERE p.booking_group_id = g.id AND p.status IN ('captured', 'refunded', 'partially_refunded')), 0)::int AS paid_paise,
            cp.code AS coupon_code
     FROM booking_groups g
     JOIN customers c ON c.id = g.customer_id
     LEFT JOIN coupons cp ON cp.id = g.coupon_id
     WHERE g.access_token_hash = $1`,
    [sha256(token)],
  );
  const g = grpRows[0];
  if (!g) return null;

  const children = await db.query<BookingView>(`${VIEW_SELECT} WHERE b.group_id = $1 ORDER BY b.starts_at, b.created_at, b.id`, [g.id]);
  const hold = children.find((c) => c.status === "pending_payment" && c.hold_expires_at)?.hold_expires_at ?? null;
  return {
    ...g,
    hold_expires_at: hold,
    bookings: children.map((c) => ({ ...c, token: bookingAccessToken(c.id) })),
  };
}

/** Refund amount a customer is entitled to if they cancel now, per the configured policy. */
export function refundEntitlement(b: Pick<BookingView, "starts_at" | "paid_paise" | "refunded_paise">, s: BusinessSettings, now = new Date()) {
  const hours = (new Date(b.starts_at).getTime() - now.getTime()) / 3600_000;
  const refundable = b.paid_paise - b.refunded_paise;
  if (refundable <= 0) return { amount: 0, percent: 0, hours };
  if (hours >= s.cancellation.full_refund_hours) return { amount: refundable, percent: 100, hours };
  if (hours >= s.cancellation.partial_refund_hours) {
    const pct = s.cancellation.partial_refund_percent;
    return { amount: Math.floor((refundable * pct) / 100 / 100) * 100, percent: pct, hours };
  }
  return { amount: 0, percent: 0, hours };
}

function computeOrderTotalsWithCoupon(
  subtotalPaise: number,
  feePaise: number,
  coupon: QuoteCoupon | null,
  couponCode: string,
  settings: BusinessSettings,
) {
  let discount = 0;
  if (couponCode) {
    if (!coupon) throw new BookingError("This code is not valid or has expired.", "invalid", 400);
    if (subtotalPaise < coupon.min_order_paise) {
      throw new BookingError(`Valid on orders of ₹${coupon.min_order_paise / 100} or more.`, "invalid", 400);
    }
    discount = coupon.kind === "percent" ? Math.round((subtotalPaise * coupon.value) / 100) : coupon.value;
    if (coupon.max_discount_paise != null) discount = Math.min(discount, coupon.max_discount_paise);
    discount = Math.min(Math.round(discount / 100) * 100, subtotalPaise);
  }
  const taxable = subtotalPaise - discount + feePaise;
  const tax = settings.gst_enabled ? Math.round((taxable * settings.gst_rate_bp) / 10_000) : 0;
  const total = taxable + tax;
  const pct = Math.min(100, Math.max(0, settings.advance_percent));
  let advance = Math.ceil((total * pct) / 100 / 100) * 100;
  advance = Math.min(total, Math.max(advance, total > 0 ? 100 : 0));
  return { discount_paise: discount, tax_paise: tax, total_paise: total, advance_paise: advance };
}

async function syncDiscountAndTaxItems(
  q: Queryable,
  bookingId: string,
  discountPaise: number,
  couponCode: string | null,
  taxPaise: number,
  gstRateBp: number,
) {
  await q.query(`DELETE FROM booking_items WHERE booking_id = $1 AND kind IN ('discount', 'tax')`, [bookingId]);
  const maxSortRow = await q.query<{ next_sort: number }>(
    `SELECT COALESCE(MAX(sort), -1)::int + 1 AS next_sort FROM booking_items WHERE booking_id = $1`,
    [bookingId],
  );
  let sort = maxSortRow[0]?.next_sort ?? 0;
  if (discountPaise > 0 && couponCode) {
    await q.query(
      `INSERT INTO booking_items(booking_id, kind, code, label, quantity, amount_paise, sort) VALUES ($1,'discount',$2,$3,1,$4,$5)`,
      [bookingId, couponCode, `Discount (${couponCode})`, -discountPaise, sort++],
    );
  }
  if (taxPaise > 0) {
    await q.query(
      `INSERT INTO booking_items(booking_id, kind, code, label, quantity, amount_paise, sort) VALUES ($1,'tax','gst',$2,1,$3,$4)`,
      [bookingId, `GST (${(gstRateBp / 100).toFixed(0)}%)`, taxPaise, sort++],
    );
  }
}

/**
 * Applies or removes (when `couponCode` is empty) a promo coupon on an unpaid (`pending_payment`)
 * single booking or combined bulk order, recomputing discount, GST, total, and advance.
 */
export async function applyCouponToPendingOrder(input: { bookingToken?: string; groupToken?: string; couponCode: string }) {
  const db = await getDb();
  const code = input.couponCode.trim().toUpperCase();

  return db.tx(async (q) => {
    const [settings, coupon] = await Promise.all([getSettings(q), findCoupon(q, code)]);

    if (input.groupToken) {
      const grpRows = await q.query<{ id: string; subtotal_paise: number; fee_paise: number }>(
        `SELECT id, subtotal_paise, fee_paise FROM booking_groups WHERE access_token_hash = $1 FOR UPDATE`,
        [sha256(input.groupToken)],
      );
      const grp = grpRows[0];
      if (!grp) throw new BookingError("Order not found", "not_found", 404);

      const children = await q.query<{ id: string; status: BookingStatus; subtotal_paise: number; fee_paise: number; hold_expires_at: string | null }>(
        `SELECT id, status, subtotal_paise, fee_paise, hold_expires_at FROM bookings WHERE group_id = $1 ORDER BY created_at FOR UPDATE`,
        [grp.id],
      );
      if (!children.length || children.some((c) => c.status !== "pending_payment")) {
        throw new BookingError("Coupons can only be changed before payment is completed.", "invalid", 409);
      }
      if (children.some((c) => c.hold_expires_at && new Date(c.hold_expires_at) < new Date())) {
        throw new BookingError("The payment window for this order has closed.", "invalid", 409);
      }
      const paid = await q.query(`SELECT 1 FROM payments WHERE booking_group_id = $1 AND status IN ('captured', 'refunded', 'partially_refunded')`, [grp.id]);
      if (paid.length) throw new BookingError("Payment has already been captured for this order.", "invalid", 409);

      const totals = computeOrderTotalsWithCoupon(grp.subtotal_paise, grp.fee_paise, coupon, code, settings);
      const couponId = code && coupon ? coupon.id : null;
      const appliedCode = code && coupon ? coupon.code : null;

      await q.query(
        `UPDATE booking_groups SET discount_paise = $2, tax_paise = $3, total_paise = $4, advance_paise = $5, coupon_id = $6, updated_at = now() WHERE id = $1`,
        [grp.id, totals.discount_paise, totals.tax_paise, totals.total_paise, totals.advance_paise, couponId],
      );

      const subtotals = children.map((c) => c.subtotal_paise);
      const itemDiscounts = allocateProportionally(totals.discount_paise, subtotals);
      const itemTaxables = children.map((c, i) => c.subtotal_paise - itemDiscounts[i] + c.fee_paise);
      const itemTaxes = allocateProportionally(totals.tax_paise, itemTaxables);
      const itemTotals = children.map((_, i) => itemTaxables[i] + itemTaxes[i]);
      const itemAdvances = allocateProportionally(totals.advance_paise, itemTotals);

      for (let i = 0; i < children.length; i++) {
        await q.query(
          `UPDATE bookings SET discount_paise = $2, tax_paise = $3, total_paise = $4, advance_paise = $5, coupon_id = $6, updated_at = now() WHERE id = $1`,
          [children[i].id, itemDiscounts[i], itemTaxes[i], itemTotals[i], itemAdvances[i], couponId],
        );
        await syncDiscountAndTaxItems(q, children[i].id, itemDiscounts[i], appliedCode, itemTaxes[i], settings.gst_rate_bp);
      }

      return { couponCode: appliedCode, ...totals };
    }

    if (!input.bookingToken) throw new BookingError("Missing booking token", "invalid", 400);
    const rows = await q.query<{
      id: string;
      group_id: string | null;
      status: BookingStatus;
      subtotal_paise: number;
      fee_paise: number;
      hold_expires_at: string | null;
    }>(
      `SELECT id, group_id, status, subtotal_paise, fee_paise, hold_expires_at FROM bookings WHERE access_token_hash = $1 FOR UPDATE`,
      [sha256(input.bookingToken)],
    );
    const b = rows[0];
    if (!b) throw new BookingError("Booking not found", "not_found", 404);
    if (b.group_id) throw new BookingError("Apply coupons from your combined order page.", "invalid", 409);
    if (b.status !== "pending_payment") throw new BookingError("Coupons can only be changed before payment is completed.", "invalid", 409);
    if (b.hold_expires_at && new Date(b.hold_expires_at) < new Date()) {
      throw new BookingError("The payment window for this booking has closed.", "invalid", 409);
    }
    const paid = await q.query(`SELECT 1 FROM payments WHERE booking_id = $1 AND status IN ('captured', 'refunded', 'partially_refunded')`, [b.id]);
    if (paid.length) throw new BookingError("Payment has already been captured for this booking.", "invalid", 409);

    const totals = computeOrderTotalsWithCoupon(b.subtotal_paise, b.fee_paise, coupon, code, settings);
    const couponId = code && coupon ? coupon.id : null;
    const appliedCode = code && coupon ? coupon.code : null;

    await q.query(
      `UPDATE bookings SET discount_paise = $2, tax_paise = $3, total_paise = $4, advance_paise = $5, coupon_id = $6, updated_at = now() WHERE id = $1`,
      [b.id, totals.discount_paise, totals.tax_paise, totals.total_paise, totals.advance_paise, couponId],
    );
    await syncDiscountAndTaxItems(q, b.id, totals.discount_paise, appliedCode, totals.tax_paise, settings.gst_rate_bp);

    return { couponCode: appliedCode, ...totals };
  });
}
