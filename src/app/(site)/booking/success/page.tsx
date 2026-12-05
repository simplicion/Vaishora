import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { getDb } from "@/server/db";
import { getBookingByToken, getBookingGroupByToken } from "@/server/bookings";
import { reconcilePendingPaymentForBooking, reconcilePendingPaymentForGroup } from "@/server/payments/service";
import { formatPaise } from "@/lib/money";
import { formatIstDate, formatIstTime } from "@/lib/time";
import { TrackMetaPurchase } from "@/components/site/MetaPixel";
import { AdaptiveSkeleton } from "@/components/site/AdaptiveSkeleton";

export const metadata: Metadata = {
  title: "Booking confirmed",
  robots: { index: false, follow: false },
};

async function SuccessContent({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; group?: string }>;
}) {
  await connection();
  const [sp, jar] = await Promise.all([searchParams, cookies()]);
  const cookieVal = jar.get("vsh_last_success")?.value ?? "";
  const groupToken = sp.group || (cookieVal.startsWith("g:") ? cookieVal.slice(2) : undefined);
  const bookingToken = sp.token || (cookieVal.startsWith("b:") ? cookieVal.slice(2) : undefined);
  const db = await getDb();

  if (groupToken) {
    let group = await getBookingGroupByToken(groupToken, db);
    if (!group) notFound();
    if (group.paid_paise <= 0) {
      const rec = await reconcilePendingPaymentForGroup(group.id, db);
      if (rec.reconciled) {
        const refreshed = await getBookingGroupByToken(groupToken, db);
        if (refreshed) group = refreshed;
      }
    }
    if (group.paid_paise <= 0) {
      redirect(`/booking/bulk/${groupToken}?pay=retry`);
    }
    const primary = group.bookings[0];
    const balanceRemaining = Math.max(0, group.total_paise - group.paid_paise);

    return (
      <div className="container-v max-w-2xl py-8 md:py-14">
        <TrackMetaPurchase
          orderCode={group.code}
          params={{
            content_type: "product",
            content_ids: group.bookings.map((b) => b.design_slug),
            num_items: group.bookings.length,
            value: group.total_paise / 100,
            currency: "INR",
          }}
        />
        <div className="card p-6 sm:p-8 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">
            <span className="h-2 w-2 rounded-full bg-success" />
            <span>Payment received · Order confirmed</span>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted">Order ID</p>
            <h1 className="mt-1 text-3xl sm:text-4xl tracking-wide text-plum">{group.code}</h1>
            <p className="mt-2 text-sm text-muted">
              Your {group.bookings.length} {group.bookings.length === 1 ? "session is" : "sessions are"} confirmed and scheduled.
            </p>
          </div>

          <ul className="divide-y hairline border-y hairline">
            {group.bookings.map((b) => (
              <li key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-plum-ink">{b.design_name}</p>
                  <p className="text-xs text-muted">
                    {formatIstDate(b.starts_at)}, {formatIstTime(b.starts_at)} · {b.artist_name ?? "Assigned artist"}
                  </p>
                </div>
                <span className="font-semibold text-plum">{formatPaise(b.total_paise)}</span>
              </li>
            ))}
          </ul>

          {primary && (
            <div className="rounded-[var(--radius-sm)] bg-blush/45 p-3.5 text-xs sm:text-sm space-y-1">
              <p className="font-semibold text-plum-ink">Event address</p>
              <p className="text-muted">
                {primary.address_line}, {primary.locality}, {primary.city}
              </p>
            </div>
          )}

          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Paid online</dt>
              <dd className="font-semibold text-success">{formatPaise(group.paid_paise)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Balance after work</dt>
              <dd className="font-semibold">{balanceRemaining > 0 ? formatPaise(balanceRemaining) : "₹0 (Paid in full)"}</dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link href={`/booking/bulk/${groupToken}`} className="btn btn-primary">
              View full order details
            </Link>
            <Link href="/account" className="btn btn-secondary">
              My bookings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (bookingToken) {
    let b = await getBookingByToken(bookingToken, db);
    if (!b) notFound();
    const isConfirmedish = (status: string) =>
      ["paid", "awaiting_artist_assignment", "awaiting_artist_confirmation", "confirmed", "in_progress", "completed"].includes(status);
    if (b.paid_paise <= 0 || !isConfirmedish(b.status)) {
      const rec = await reconcilePendingPaymentForBooking(b.id, db);
      if (rec.reconciled) {
        const refreshed = await getBookingByToken(bookingToken, db);
        if (refreshed) b = refreshed;
      }
    }
    const confirmedish = isConfirmedish(b.status);
    if (b.paid_paise <= 0 || !confirmedish) {
      redirect(`/booking/${bookingToken}?pay=retry`);
    }
    const balanceRemaining = Math.max(0, b.total_paise - b.paid_paise);

    return (
      <div className="container-v max-w-2xl py-8 md:py-14">
        <TrackMetaPurchase
          orderCode={b.code}
          params={{
            content_type: "product",
            content_ids: [b.design_slug],
            content_name: b.design_name,
            num_items: 1,
            value: b.total_paise / 100,
            currency: "INR",
          }}
        />
        <div className="card p-6 sm:p-8 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">
            <span className="h-2 w-2 rounded-full bg-success" />
            <span>Payment received · Order confirmed</span>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted">Booking ID</p>
            <h1 className="mt-1 text-3xl sm:text-4xl tracking-wide text-plum">{b.code}</h1>
            <p className="mt-2 text-sm text-muted">
              Payment received. Your booking is confirmed and scheduled for your selected date and time.
            </p>
          </div>

          <dl className="grid gap-3 border-y hairline py-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted">Design</dt>
              <dd className="font-semibold text-plum-ink">{b.design_name}</dd>
            </div>
            <div>
              <dt className="text-muted">Artist</dt>
              <dd className="font-semibold text-plum-ink">{b.artist_name || "Assigned artist"}</dd>
            </div>
            <div>
              <dt className="text-muted">Date &amp; time (IST)</dt>
              <dd className="font-semibold">
                {formatIstDate(b.starts_at)}, {formatIstTime(b.starts_at)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Area</dt>
              <dd className="font-semibold">{b.locality}, {b.city}</dd>
            </div>
          </dl>

          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Total</dt>
              <dd className="font-semibold text-plum">{formatPaise(b.total_paise)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Paid online</dt>
              <dd className="font-semibold text-success">{formatPaise(b.paid_paise)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Balance after work</dt>
              <dd className="font-semibold">{balanceRemaining > 0 ? formatPaise(balanceRemaining) : "₹0 (Paid in full)"}</dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link href={`/booking/${bookingToken}`} className="btn btn-primary">
              View full booking details
            </Link>
            <Link href="/account" className="btn btn-secondary">
              My bookings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  notFound();
}

export default function BookingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; group?: string }>;
}) {
  return (
    <Suspense fallback={<AdaptiveSkeleton variant="booking" />}>
      <SuccessContent searchParams={searchParams} />
    </Suspense>
  );
}
