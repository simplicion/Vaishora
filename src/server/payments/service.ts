import "server-only";
import { getDb, Queryable } from "../db";
import { BookingError, getBookingByToken, getBookingGroupByToken, recordStatus, transitionBooking } from "../bookings";
import { notifyTeam, queueEmail } from "../email";
import { formatPaise } from "@/lib/money";
import { formatIstDate, formatIstTime } from "@/lib/time";
import { getPaymentProvider, PaymentProvider, PaymentProviderError, ProviderPayment } from "./provider";
import { sendMetaPurchaseForBooking, sendMetaPurchaseForGroup } from "../meta-capi";
import type { BookingStatus } from "@/lib/booking-status";

export type PaymentTarget = string | { bookingToken?: string; groupToken?: string };

function normalizeTarget(target: PaymentTarget): { bookingToken?: string; groupToken?: string } {
  return typeof target === "string" ? { bookingToken: target } : target;
}

type DbClient = Awaited<ReturnType<typeof getDb>>;

async function reconcileOrdersWithProvider(
  db: DbClient,
  provider: PaymentProvider,
  rows: Array<{ provider_order_id: string; amount_paise: number }>,
): Promise<{ reconciled: boolean; bookingId?: string | null; bookingGroupId?: string | null }> {
  for (const row of rows) {
    let payments: ProviderPayment[];
    try {
      payments = await provider.fetchOrderPayments(row.provider_order_id);
    } catch {
      continue;
    }
    const candidate =
      payments.find((p) => p.order_id === row.provider_order_id && p.amount === row.amount_paise && p.currency === "INR" && p.status === "captured") ??
      payments.find((p) => p.order_id === row.provider_order_id && p.amount === row.amount_paise && p.currency === "INR" && p.status === "authorized");
    if (!candidate) continue;

    let verified = candidate;
    try {
      verified = await captureAuthorizedPayment(provider, candidate, row.amount_paise);
    } catch {
      continue;
    }
    if (verified.status !== "captured") continue;

    const result = await db.tx((q) => applyPayment(q, verified, "system"));
    if (result.outcome === "captured") {
      if (result.sendCapi) {
        if (result.bookingGroupId) void sendMetaPurchaseForGroup(db, result.bookingGroupId).catch(() => {});
        else if (result.bookingId) void sendMetaPurchaseForBooking(db, result.bookingId).catch(() => {});
      }
      return { reconciled: true, bookingId: result.bookingId, bookingGroupId: result.bookingGroupId };
    }
  }
  return { reconciled: false };
}

/** Server-authoritative reconciliation for a single booking against the payment provider. */
export async function reconcilePendingPaymentForBooking(bookingId: string, existingDb?: DbClient) {
  const provider = getPaymentProvider();
  if (!provider) return { reconciled: false };
  const db = existingDb ?? (await getDb());
  const rows = await db.query<{ provider_order_id: string; amount_paise: number }>(
    `SELECT provider_order_id, amount_paise
     FROM payments
     WHERE booking_id = $1 AND provider = $2 AND status IN ('created', 'attempted', 'failed')
     ORDER BY created_at DESC LIMIT 3`,
    [bookingId, provider.name],
  );
  if (!rows.length) return { reconciled: false };
  return reconcileOrdersWithProvider(db, provider, rows);
}

/** Server-authoritative reconciliation for a bulk booking group against the payment provider. */
export async function reconcilePendingPaymentForGroup(groupId: string, existingDb?: DbClient) {
  const provider = getPaymentProvider();
  if (!provider) return { reconciled: false };
  const db = existingDb ?? (await getDb());
  const rows = await db.query<{ provider_order_id: string; amount_paise: number }>(
    `SELECT provider_order_id, amount_paise
     FROM payments
     WHERE booking_group_id = $1 AND provider = $2 AND status IN ('created', 'attempted', 'failed')
     ORDER BY created_at DESC LIMIT 3`,
    [groupId, provider.name],
  );
  if (!rows.length) return { reconciled: false };
  return reconcileOrdersWithProvider(db, provider, rows);
}

export async function reconcilePaymentByTarget(target: PaymentTarget): Promise<{
  outcome: "confirmed" | "pending" | "unpaid";
  bookingToken?: string;
  groupToken?: string;
}> {
  const db = await getDb();
  const { bookingToken, groupToken } = normalizeTarget(target);

  if (groupToken) {
    const group = await getBookingGroupByToken(groupToken, db);
    if (!group) throw new BookingError("Order not found", "not_found", 404);
    if (group.paid_paise > 0) return { outcome: "confirmed", groupToken };
    const rec = await reconcilePendingPaymentForGroup(group.id, db);
    if (rec.reconciled) return { outcome: "confirmed", groupToken };
    return { outcome: "unpaid", groupToken };
  }

  if (!bookingToken) throw new BookingError("Missing booking token", "invalid", 400);
  const booking = await getBookingByToken(bookingToken, db);
  if (!booking) throw new BookingError("Booking not found", "not_found", 404);
  if (booking.paid_paise > 0) return { outcome: "confirmed", bookingToken };
  const rec = await reconcilePendingPaymentForBooking(booking.id, db);
  if (rec.reconciled) return { outcome: "confirmed", bookingToken };
  return { outcome: "unpaid", bookingToken };
}

export async function createPaymentOrder(target: PaymentTarget) {
  const provider = getPaymentProvider();
  if (!provider) throw new PaymentProviderError("Online payment is not configured yet. Please contact us on WhatsApp to complete your booking.", 503);
  const db = await getDb();
  const { bookingToken, groupToken } = normalizeTarget(target);

  if (groupToken) {
    const group = await getBookingGroupByToken(groupToken, db);
    if (!group) throw new BookingError("Order not found", "not_found", 404);
    const pending = group.bookings.filter((b) => b.status === "pending_payment");
    if (!pending.length) throw new BookingError("This order has already been paid or does not need a payment.", "already_paid", 409);
    if (pending.length !== group.bookings.length) {
      throw new BookingError("Some bookings in this order are no longer pending payment. Please start a fresh checkout.", "invalid", 409);
    }
    const rec = await reconcilePendingPaymentForGroup(group.id, db);
    if (rec.reconciled) {
      throw new BookingError("This order has already been paid and confirmed.", "already_paid", 409);
    }
    if (group.hold_expires_at && new Date(group.hold_expires_at) < new Date()) {
      throw new BookingError("The payment window for this order has closed. Please book the slots again.", "invalid", 409);
    }
    if (group.advance_paise <= 0) throw new BookingError("No advance payment is due for this order.", "invalid", 409);

    const open = await db.query<{ provider_order_id: string }>(
      `SELECT provider_order_id FROM payments WHERE booking_group_id = $1 AND provider = $2 AND status IN ('created', 'attempted', 'failed') AND amount_paise = $3
       ORDER BY created_at DESC LIMIT 1`,
      [group.id, provider.name, group.advance_paise],
    );
    let orderId = open[0]?.provider_order_id;
    if (!orderId) {
      const order = await provider.createOrder(group.advance_paise, group.code, { booking_group_code: group.code, booking_group_id: group.id });
      orderId = order.id;
      await db.query(
        `INSERT INTO payments(booking_group_id, provider, provider_order_id, amount_paise, status, raw) VALUES ($1, $2, $3, $4, 'created', $5::jsonb)`,
        [group.id, provider.name, orderId, group.advance_paise, JSON.stringify(order.raw)],
      );
    }
    return {
      provider: provider.name,
      keyId: provider.keyId,
      orderId,
      amount: group.advance_paise,
      currency: "INR",
      bookingCode: group.code,
      prefill: { name: group.customer_name, contact: group.customer_phone, email: group.customer_email ?? undefined },
    };
  }

  if (!bookingToken) throw new BookingError("Missing booking token", "invalid", 400);
  const booking = await getBookingByToken(bookingToken, db);
  if (!booking) throw new BookingError("Booking not found", "not_found", 404);
  if (booking.group_id) throw new BookingError("This booking is part of a combined order. Complete payment from your order page.", "invalid", 409);
  if (booking.status !== "pending_payment") {
    if (booking.paid_paise > 0) throw new BookingError("This booking has already been paid and confirmed.", "already_paid", 409);
    throw new BookingError("This booking does not need a payment.", "invalid", 409);
  }
  const rec = await reconcilePendingPaymentForBooking(booking.id, db);
  if (rec.reconciled) {
    throw new BookingError("This booking has already been paid and confirmed.", "already_paid", 409);
  }
  if (booking.hold_expires_at && new Date(booking.hold_expires_at) < new Date())
    throw new BookingError("The payment window for this booking has closed. Please book the slot again.", "invalid", 409);
  if (booking.advance_paise <= 0) throw new BookingError("No advance payment is due for this booking.", "invalid", 409);

  // Reuse an open order for the same amount so retries don't create duplicate orders.
  const open = await db.query<{ provider_order_id: string }>(
    `SELECT provider_order_id FROM payments WHERE booking_id = $1 AND provider = $2 AND status IN ('created', 'attempted', 'failed') AND amount_paise = $3
     ORDER BY created_at DESC LIMIT 1`,
    [booking.id, provider.name, booking.advance_paise],
  );
  let orderId = open[0]?.provider_order_id;
  if (!orderId) {
    const order = await provider.createOrder(booking.advance_paise, booking.code, { booking_code: booking.code, booking_id: booking.id });
    orderId = order.id;
    await db.query(
      `INSERT INTO payments(booking_id, provider, provider_order_id, amount_paise, status, raw) VALUES ($1, $2, $3, $4, 'created', $5::jsonb)`,
      [booking.id, provider.name, orderId, booking.advance_paise, JSON.stringify(order.raw)],
    );
  }
  return {
    provider: provider.name,
    keyId: provider.keyId,
    orderId,
    amount: booking.advance_paise,
    currency: "INR",
    bookingCode: booking.code,
    prefill: { name: booking.customer_name, contact: booking.customer_phone, email: booking.customer_email ?? undefined },
  };
}

async function finalizePaidBooking(
  q: Queryable,
  b: { id: string; status: BookingStatus; artist_id: string | null; coupon_id: string | null },
  actor: "system" | "webhook",
  paymentId: string,
  countCoupon: boolean,
) {
  if (b.status === "pending_payment" || b.status === "expired") {
    const revived = b.status === "expired";
    let artistId = b.artist_id;
    if (revived && artistId) {
      // The slot was released when the hold expired; keep the artist only if nobody else took it.
      await q.query(`SAVEPOINT revive`);
      try {
        await transitionBooking(q, b.id, "paid", { type: actor }, "Payment confirmed after the hold expired");
        await q.query(`RELEASE SAVEPOINT revive`);
      } catch (e) {
        if ((e as { code?: string }).code !== "23P01") throw e;
        await q.query(`ROLLBACK TO SAVEPOINT revive`);
        await q.query(`UPDATE bookings SET artist_id = NULL WHERE id = $1`, [b.id]);
        artistId = null;
        await transitionBooking(q, b.id, "paid", { type: actor }, "Payment confirmed after the hold expired; original slot was taken");
      }
    } else {
      await transitionBooking(q, b.id, "paid", { type: actor }, revived ? "Payment confirmed after the hold expired" : "Advance payment verified");
    }
    if (countCoupon && b.coupon_id) await q.query(`UPDATE coupons SET used_count = used_count + 1 WHERE id = $1`, [b.coupon_id]);
    await transitionBooking(
      q,
      b.id,
      artistId ? "awaiting_artist_confirmation" : "awaiting_artist_assignment",
      { type: "system" },
      artistId ? "Artist requested; waiting for their confirmation" : "Needs manual artist assignment",
    );
    await queueNotifications(q, b.id);
    return true;
  } else {
    // Captured payment for a booking that is already cancelled/refunded etc. — flag for the team.
    await recordStatus(q, b.id, b.status, b.status, { type: actor }, `Payment ${paymentId} captured while booking was ${b.status}; review required`);
    return false;
  }
}

/**
 * Apply a provider-confirmed payment to its booking (or bulk booking group). Idempotent: safe to
 * call from the checkout callback and from webhooks, in any order, any number of times.
 */
export async function applyPayment(q: Queryable, p: ProviderPayment, actor: "system" | "webhook") {
  const rows = await q.query<{ id: string; booking_id: string | null; booking_group_id: string | null; amount_paise: number; status: string }>(
    `SELECT id, booking_id, booking_group_id, amount_paise, status FROM payments WHERE provider_order_id = $1 FOR UPDATE`,
    [p.order_id],
  );
  const pay = rows[0];
  if (!pay) throw new BookingError("Unknown payment order", "not_found", 404);

  if (p.status === "failed") {
    if (pay.status !== "captured") {
      await q.query(`UPDATE payments SET status = 'failed', provider_payment_id = COALESCE(provider_payment_id, $2), failure_reason = $3, updated_at = now() WHERE id = $1`, [
        pay.id,
        p.id,
        p.error_description ?? "Payment failed",
      ]);
    }
    return { outcome: "failed" as const, bookingId: pay.booking_id, bookingGroupId: pay.booking_group_id };
  }
  if (p.status !== "captured") return { outcome: "pending" as const, bookingId: pay.booking_id, bookingGroupId: pay.booking_group_id };
  if (p.amount !== pay.amount_paise || p.currency !== "INR") {
    await q.query(`UPDATE payments SET failure_reason = 'amount_mismatch', raw = $2::jsonb, updated_at = now() WHERE id = $1`, [pay.id, JSON.stringify(p)]);
    throw new BookingError("Payment amount does not match the booking. Our team has been alerted.", "invalid", 409);
  }
  if (pay.status === "captured") return { outcome: "captured" as const, bookingId: pay.booking_id, bookingGroupId: pay.booking_group_id };

  await q.query(`UPDATE payments SET status = 'captured', provider_payment_id = $2, raw = $3::jsonb, failure_reason = NULL, updated_at = now() WHERE id = $1`, [
    pay.id,
    p.id,
    JSON.stringify(p),
  ]);

  if (pay.booking_group_id) {
    const grp = (await q.query<{ coupon_id: string | null }>(`SELECT coupon_id FROM booking_groups WHERE id = $1`, [pay.booking_group_id]))[0];
    const children = await q.query<{ id: string; status: BookingStatus; artist_id: string | null; coupon_id: string | null }>(
      `SELECT id, status, artist_id, coupon_id FROM bookings WHERE group_id = $1 ORDER BY created_at FOR UPDATE`,
      [pay.booking_group_id],
    );
    let couponCounted = false;
    let finalizedCount = 0;
    for (const b of children) {
      const shouldCountCoupon = !couponCounted && !!(b.coupon_id || grp?.coupon_id);
      const finalized = await finalizePaidBooking(q, b, actor, p.id, shouldCountCoupon);
      if (finalized) finalizedCount++;
      if (shouldCountCoupon) couponCounted = true;
    }
    if (finalizedCount > 0) {
      await queueGroupPaidEmails(q, pay.booking_group_id);
    }
    return { outcome: "captured" as const, bookingId: children[0]?.id ?? null, bookingGroupId: pay.booking_group_id, sendCapi: finalizedCount > 0 };
  }

  const b = (await q.query<{ id: string; status: BookingStatus; artist_id: string | null; coupon_id: string | null }>(
    `SELECT id, status, artist_id, coupon_id FROM bookings WHERE id = $1 FOR UPDATE`,
    [pay.booking_id],
  ))[0];
  const finalized = await finalizePaidBooking(q, b, actor, p.id, true);
  if (finalized) {
    await queueBookingPaidEmails(q, b.id);
  }
  return { outcome: "captured" as const, bookingId: b.id, bookingGroupId: null, sendCapi: finalized };
}

async function queueBookingPaidEmails(q: Queryable, bookingId: string) {
  const r = (
    await q.query<{
      code: string;
      starts_at: string;
      total_paise: number;
      advance_paise: number;
      artist_id: string | null;
      customer_name: string;
      customer_phone: string | null;
      customer_email: string | null;
      design_name: string;
      locality_name: string;
      artist_name: string | null;
    }>(
      `SELECT b.code, b.starts_at, b.total_paise, b.advance_paise, b.artist_id,
              c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email,
              d.name AS design_name, l.name AS locality_name, ar.name AS artist_name
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       JOIN designs d ON d.id = b.design_id
       JOIN localities l ON l.id = b.locality_id
       LEFT JOIN artists ar ON ar.id = b.artist_id
       WHERE b.id = $1`,
      [bookingId],
    )
  )[0];
  if (!r) return;

  const when = `${formatIstDate(r.starts_at)} at ${formatIstTime(r.starts_at)} (IST)`;
  if (r.customer_email) {
    queueEmail({
      to: r.customer_email,
      template: "booking_paid_customer",
      bookingId,
      subject: `Advance paid for booking ${r.code} — ${formatIstDate(r.starts_at)}`,
      heading: "Your advance payment is confirmed",
      paragraphs: [
        `Hi ${r.customer_name}, we've received your advance of ${formatPaise(r.advance_paise)} for booking ${r.code}.`,
        `${r.design_name} in ${r.locality_name} on ${when}. Total: ${formatPaise(r.total_paise)} (remaining balance: ${formatPaise(Math.max(0, r.total_paise - r.advance_paise))}).`,
        r.artist_name
          ? `We've notified ${r.artist_name} and will email you as soon as they confirm.`
          : "Our team is assigning an artist to your booking and will confirm shortly.",
      ],
      cta: { label: "View your bookings", path: "/account" },
    });
  }

  notifyTeam({
    template: "booking_paid_admin",
    artistId: r.artist_id,
    subject: `Paid booking ${r.code} (${formatPaise(r.advance_paise)})`,
    heading: `New paid booking ${r.code}`,
    paragraphs: [
      `Customer: ${r.customer_name}${r.customer_phone ? ` (${r.customer_phone})` : ""}`,
      `Session: ${r.design_name} in ${r.locality_name} on ${when}`,
      `Advance paid: ${formatPaise(r.advance_paise)} of ${formatPaise(r.total_paise)}.`,
      r.artist_name ? `Requested artist: ${r.artist_name} (notified).` : "Needs manual artist assignment.",
    ],
    path: `/admin/bookings/${bookingId}`,
  });
}

async function queueGroupPaidEmails(q: Queryable, groupId: string) {
  const g = (
    await q.query<{
      code: string;
      total_paise: number;
      advance_paise: number;
      customer_name: string;
      customer_phone: string | null;
      customer_email: string | null;
    }>(
      `SELECT bg.code, bg.total_paise, bg.advance_paise,
              c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email
       FROM booking_groups bg
       JOIN customers c ON c.id = bg.customer_id
       WHERE bg.id = $1`,
      [groupId],
    )
  )[0];
  if (!g) return;

  const items = await q.query<{
    id: string;
    code: string;
    starts_at: string;
    artist_id: string | null;
    design_name: string;
    locality_name: string;
    artist_name: string | null;
  }>(
    `SELECT b.id, b.code, b.starts_at, b.artist_id,
            d.name AS design_name, l.name AS locality_name, ar.name AS artist_name
     FROM bookings b
     JOIN designs d ON d.id = b.design_id
     JOIN localities l ON l.id = b.locality_id
     LEFT JOIN artists ar ON ar.id = b.artist_id
     WHERE b.group_id = $1
     ORDER BY b.created_at`,
    [groupId],
  );
  if (!items.length) return;

  const summaryLines = items.map(
    (it) => `• ${it.code}: ${it.design_name} on ${formatIstDate(it.starts_at)} at ${formatIstTime(it.starts_at)} (${it.artist_name ?? "Artist to be assigned"})`,
  );
  const unassignedCount = items.filter((it) => !it.artist_id).length;

  if (g.customer_email) {
    queueEmail({
      to: g.customer_email,
      template: "bulk_booking_paid_customer",
      bookingId: items[0].id,
      subject: `Advance paid for order ${g.code} (${items.length} ${items.length === 1 ? "booking" : "bookings"})`,
      heading: "Your advance payment is confirmed",
      paragraphs: [
        `Hi ${g.customer_name}, we've received your advance of ${formatPaise(g.advance_paise)} for order ${g.code}. Total: ${formatPaise(g.total_paise)} (remaining balance: ${formatPaise(Math.max(0, g.total_paise - g.advance_paise))}).`,
        ...summaryLines,
        "We've notified the artist(s) and will email you as each session is confirmed.",
      ],
      cta: { label: "View your bookings", path: "/account" },
    });
  }

  notifyTeam({
    template: "bulk_booking_paid_admin",
    subject: `Paid order ${g.code} (${items.length} ${items.length === 1 ? "booking" : "bookings"}, ${formatPaise(g.advance_paise)})`,
    heading: `New paid order ${g.code}`,
    paragraphs: [
      `Customer: ${g.customer_name}${g.customer_phone ? ` (${g.customer_phone})` : ""}`,
      `Advance paid: ${formatPaise(g.advance_paise)} of ${formatPaise(g.total_paise)}.`,
      ...summaryLines,
      ...(unassignedCount > 0 ? [`${unassignedCount} booking(s) need manual artist assignment.`] : ["All requested artists have been notified."]),
    ],
    path: `/admin/bookings?q=${encodeURIComponent(g.code)}`,
  });
}

async function queueNotifications(q: Queryable, bookingId: string) {
  const rows = await q.query<{ phone: string; code: string }>(
    `SELECT c.phone, b.code FROM bookings b JOIN customers c ON c.id = b.customer_id WHERE b.id = $1`,
    [bookingId],
  );
  if (!rows[0]) return;
  // Delivery requires a WhatsApp Business / SMS provider (see docs/IMPLEMENTATION_STATUS.md).
  await q.query(
    `INSERT INTO notifications(booking_id, channel, template, recipient, payload) VALUES ($1, 'whatsapp', 'booking_paid', $2, $3::jsonb)`,
    [bookingId, rows[0].phone, JSON.stringify({ code: rows[0].code })],
  );
}

async function captureAuthorizedPayment(provider: PaymentProvider, payment: ProviderPayment, expectedAmountPaise: number): Promise<ProviderPayment> {
  if (payment.status !== "authorized") return payment;
  if (payment.amount !== expectedAmountPaise || payment.currency !== "INR") {
    throw new BookingError("Payment amount does not match the booking. Our team has been alerted.", "invalid", 409);
  }
  try {
    return await provider.capture(payment.id, payment.amount);
  } catch (e) {
    // Another request (e.g. webhook vs checkout verify) may have captured it concurrently.
    const refreshed = await provider.fetchPayment(payment.id).catch(() => null);
    if (refreshed?.status === "captured") return refreshed;
    throw e;
  }
}

/** Checkout callback: verify signature, then confirm with the provider before trusting anything. */
export async function verifyCheckout(input: {
  bookingToken?: string;
  groupToken?: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) {
  const provider = getPaymentProvider();
  if (!provider) throw new PaymentProviderError("Payment gateway not configured", 503);
  const db = await getDb();

  let own: Array<{ amount_paise: number }> = [];
  if (input.groupToken) {
    const group = await getBookingGroupByToken(input.groupToken, db);
    if (!group) throw new BookingError("Order not found", "not_found", 404);
    own = await db.query<{ amount_paise: number }>(
      `SELECT amount_paise FROM payments WHERE booking_group_id = $1 AND provider_order_id = $2`,
      [group.id, input.razorpay_order_id],
    );
  } else if (input.bookingToken) {
    const booking = await getBookingByToken(input.bookingToken, db);
    if (!booking) throw new BookingError("Booking not found", "not_found", 404);
    own = await db.query<{ amount_paise: number }>(
      `SELECT amount_paise FROM payments WHERE booking_id = $1 AND provider_order_id = $2`,
      [booking.id, input.razorpay_order_id],
    );
  }
  if (!own.length) throw new BookingError("Payment does not belong to this booking", "invalid", 400);
  if (!provider.verifyCheckoutSignature(input.razorpay_order_id, input.razorpay_payment_id, input.razorpay_signature)) {
    throw new BookingError("Payment signature could not be verified.", "invalid", 400);
  }
  let payment = await provider.fetchPayment(input.razorpay_payment_id);
  if (payment.order_id !== input.razorpay_order_id) throw new BookingError("Payment does not match the order.", "invalid", 400);
  payment = await captureAuthorizedPayment(provider, payment, own[0].amount_paise);
  const result = await db.tx((q) => applyPayment(q, payment, "system"));
  if (result.outcome === "captured" && result.sendCapi) {
    if (result.bookingGroupId) void sendMetaPurchaseForGroup(db, result.bookingGroupId).catch(() => {});
    else if (result.bookingId) void sendMetaPurchaseForBooking(db, result.bookingId).catch(() => {});
  }
  return result;
}

export async function handleRazorpayWebhook(rawBody: string, signature: string, eventId: string | null) {
  const provider = getPaymentProvider();
  if (!provider || provider.name !== "razorpay") throw new PaymentProviderError("Razorpay is not configured", 503);
  if (!provider.verifyWebhook(rawBody, signature)) throw new PaymentProviderError("Invalid webhook signature", 401);
  let event: {
    event: string;
    payload: {
      payment?: { entity: ProviderPayment };
      order?: { entity: { id: string } };
      refund?: { entity: { id: string; status: string; payment_id: string } };
    };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    throw new BookingError("Invalid JSON", "invalid", 400);
  }
  const db = await getDb();
  let paymentEntity = event.payload?.payment?.entity;
  if (!paymentEntity && event.event === "order.paid" && event.payload?.order?.entity?.id) {
    const orderPayments = await provider.fetchOrderPayments(event.payload.order.entity.id).catch(() => []);
    paymentEntity = orderPayments.find((p) => p.status === "captured") ?? orderPayments.find((p) => p.status === "authorized");
  }
  if ((event.event === "payment.authorized" || event.event === "order.paid") && paymentEntity?.status === "authorized" && paymentEntity?.order_id) {
    const row = await db.query<{ amount_paise: number }>(`SELECT amount_paise FROM payments WHERE provider = 'razorpay' AND provider_order_id = $1`, [paymentEntity.order_id]);
    if (row[0]) {
      paymentEntity = await captureAuthorizedPayment(provider, paymentEntity, row[0].amount_paise);
    }
  }
  const id = eventId ?? `${event.event}:${paymentEntity?.id ?? event.payload?.refund?.entity.id ?? Date.now()}`;
  let capiTarget: { bookingId?: string | null; bookingGroupId?: string | null } | null = null;
  const txResult = await db.tx(async (q) => {
    const inserted = await q.query(
      `INSERT INTO payment_events(id, provider, event_type, payload) VALUES ($1, 'razorpay', $2, $3::jsonb) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [id, event.event, rawBody],
    );
    if (!inserted.length) {
      const prev = await q.query<{ processed_at: string | null }>(`SELECT processed_at FROM payment_events WHERE id = $1`, [id]);
      if (prev[0]?.processed_at) return { duplicate: true };
    }
    try {
      switch (event.event) {
        case "payment.authorized":
        case "payment.captured":
        case "payment.failed":
        case "order.paid":
          if (paymentEntity) {
            const applied = await applyPayment(q, paymentEntity, "webhook");
            if (applied.outcome === "captured" && applied.sendCapi) {
              capiTarget = { bookingId: applied.bookingId, bookingGroupId: applied.bookingGroupId };
            }
          }
          break;
        case "refund.processed":
        case "refund.failed":
          if (event.payload?.refund) await applyRefundUpdate(q, event.payload.refund.entity.id, event.event === "refund.processed" ? "processed" : "failed");
          break;
        default:
          break;
      }
    } catch (e) {
      // Ignore events for Razorpay orders not created by Vaishora (e.g. dashboard payment links on the same account).
      if (!(e instanceof BookingError && e.code === "not_found")) throw e;
      console.warn(`[razorpay webhook] ignored unknown order for event ${event.event}`);
    }
    await q.query(`UPDATE payment_events SET processed_at = now() WHERE id = $1`, [id]);
    return { duplicate: false };
  });
  if (capiTarget) {
    const { bookingGroupId, bookingId } = capiTarget as { bookingId?: string | null; bookingGroupId?: string | null };
    if (bookingGroupId) void sendMetaPurchaseForGroup(db, bookingGroupId).catch(() => {});
    else if (bookingId) void sendMetaPurchaseForBooking(db, bookingId).catch(() => {});
  }
  return txResult;
}

async function applyRefundUpdate(q: Queryable, providerRefundId: string, status: "processed" | "failed") {
  const rows = await q.query<{ id: string; booking_id: string; payment_id: string }>(
    `UPDATE refunds SET status = $2, updated_at = now() WHERE provider_refund_id = $1 RETURNING id, booking_id, payment_id`,
    [providerRefundId, status],
  );
  const r = rows[0];
  if (!r || status !== "processed") return;
  await settleRefundedBooking(q, r.booking_id, r.payment_id);
}

async function settleRefundedBooking(q: Queryable, bookingId: string, paymentId: string) {
  const pending = await q.query(`SELECT 1 FROM refunds WHERE booking_id = $1 AND status = 'pending'`, [bookingId]);
  if (pending.length) return;
  const sums = await q.query<{ paid: number; refunded: number }>(
    `SELECT (SELECT amount_paise FROM payments WHERE id = $1::uuid) AS paid,
            COALESCE((SELECT sum(amount_paise) FROM refunds WHERE payment_id = $1::uuid AND status = 'processed'), 0)::int AS refunded`,
    [paymentId],
  );
  const full = sums[0].refunded >= sums[0].paid;
  await q.query(`UPDATE payments SET status = $2, updated_at = now() WHERE id = $1`, [paymentId, full ? "refunded" : "partially_refunded"]);
  const b = await q.query<{ status: BookingStatus }>(`SELECT status FROM bookings WHERE id = $1`, [bookingId]);
  if (b[0]?.status === "refund_pending") await transitionBooking(q, bookingId, "refunded", { type: "webhook" }, "Refund processed by gateway");
}

/**
 * Cancel a paid booking and refund `amount` (may be 0 when the policy gives no refund).
 * Supports both single-booking payments and bulk-group payments.
 */
export async function cancelWithRefund(
  bookingId: string,
  amountPaise: number,
  actor: { type: "customer" | "admin"; id?: string | null },
  reason: string,
) {
  const db = await getDb();
  const provider = getPaymentProvider();
  const prepared = await db.tx(async (q) => {
    const b = (await q.query<{ status: BookingStatus; group_id: string | null; advance_paise: number }>(
      `SELECT status, group_id, advance_paise FROM bookings WHERE id = $1 FOR UPDATE`,
      [bookingId],
    ))[0];
    if (!b) throw new BookingError("Booking not found", "not_found", 404);
    const pay = (await q.query<{ id: string; provider: string; provider_payment_id: string; amount_paise: number }>(
      `SELECT id, provider, provider_payment_id, amount_paise
       FROM payments
       WHERE (booking_id = $1 OR ($2::uuid IS NOT NULL AND booking_group_id = $2::uuid))
         AND status IN ('captured', 'partially_refunded')
       ORDER BY created_at DESC LIMIT 1`,
      [bookingId, b.group_id],
    ))[0];

    if (b.status === "pending_payment") {
      await transitionBooking(q, bookingId, "cancelled", actor, reason);
      return null;
    }
    if (!pay || amountPaise <= 0) {
      if (b.status !== "cancelled") await transitionBooking(q, bookingId, "cancelled", actor, `${reason} (no refund due under policy)`);
      return null;
    }
    if (!provider || provider.name !== pay.provider) throw new PaymentProviderError("Payment gateway is not configured for refunds", 503);
    const [alreadyOnPay, alreadyOnBooking] = await Promise.all([
      q.query<{ s: number }>(`SELECT COALESCE(sum(amount_paise), 0)::int AS s FROM refunds WHERE payment_id = $1 AND status <> 'failed'`, [pay.id]),
      q.query<{ s: number }>(`SELECT COALESCE(sum(amount_paise), 0)::int AS s FROM refunds WHERE booking_id = $1 AND status <> 'failed'`, [bookingId]),
    ]);
    const bookingCap = b.advance_paise - alreadyOnBooking[0].s;
    const payCap = pay.amount_paise - alreadyOnPay[0].s;
    const amount = Math.min(amountPaise, bookingCap, payCap);
    if (amount <= 0) throw new BookingError("Nothing left to refund on this payment.");
    if (b.status !== "refund_pending") await transitionBooking(q, bookingId, "refund_pending", actor, reason);
    const r = await q.query<{ id: string }>(
      `INSERT INTO refunds(payment_id, booking_id, amount_paise, status, reason, created_by) VALUES ($1, $2, $3, 'pending', $4, $5) RETURNING id`,
      [pay.id, bookingId, amount, reason, actor.type === "admin" ? actor.id ?? null : null],
    );
    return { refundId: r[0].id, pay, amount };
  });
  if (!prepared) return { refunded: 0 };

  const { refundId, pay, amount } = prepared;
  try {
    const refund = await provider!.refund(pay.provider_payment_id, amount, { booking_id: bookingId, refund_id: refundId, reason: reason.slice(0, 200) });
    await db.tx(async (q) => {
      await q.query(`UPDATE refunds SET provider_refund_id = $2, status = $3, updated_at = now() WHERE id = $1`, [refundId, refund.id, refund.status]);
      if (refund.status === "processed") await settleRefundedBooking(q, bookingId, pay.id);
    });
    return { refunded: amount };
  } catch (e) {
    // The booking stays in refund_pending so the team sees it; the failed row does not count toward totals.
    await db.query(`UPDATE refunds SET status = 'failed', reason = reason || ' — gateway error: ' || $2, updated_at = now() WHERE id = $1`, [refundId, String((e as Error).message).slice(0, 200)]);
    throw e;
  }
}
