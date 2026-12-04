import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentCustomer } from "@/server/customer-auth";
import { getDb } from "@/server/db";
import { bookingAccessToken } from "@/server/bookings";
import { currentArtist, devLoginEnabled } from "@/server/artist-auth";
import { googleAuthConfigured, sanitizeNextPath } from "@/server/google-auth";
import { STATUS_LABEL, BookingStatus } from "@/lib/booking-status";
import { formatPaise } from "@/lib/money";
import { formatIstDate, formatIstTime } from "@/lib/time";
import { AccountAuthCard } from "./AccountAuthCard";
import { AccountShell } from "@/components/account/AccountShell";
import { AdaptiveSkeleton } from "@/components/site/AdaptiveSkeleton";
import { REVIEW_ALLOWED_SQL } from "@/server/reviews";

export const metadata: Metadata = { title: "My account", robots: { index: false } };

type SP = {
  artist?: string;
  handoff_failed?: string;
  applied?: string;
  next?: string;
  tab?: string;
  q?: string;
  auth_error?: string;
  auth_message?: string;
  artist_error?: string;
  email?: string;
};

const UPCOMING = ["pending_payment", "paid", "awaiting_artist_assignment", "awaiting_artist_confirmation", "confirmed", "in_progress"];
const tone = (s: BookingStatus) =>
  s === "confirmed" || s === "completed" || s === "paid" || s === "awaiting_artist_assignment" || s === "awaiting_artist_confirmation"
    ? "bg-[#e6f2ea] text-success"
    : s === "cancelled" || s === "refunded" || s === "refund_pending"
      ? "bg-[#f6e3e3] text-danger"
      : "bg-gold/25 text-henna";

const customerStatusLabel = (s: BookingStatus) =>
  s === "paid" || s === "awaiting_artist_assignment" || s === "awaiting_artist_confirmation"
    ? "Order confirmed"
    : STATUS_LABEL[s];

async function Account({ searchParams }: { searchParams: Promise<SP> }) {
  await connection();
  const sp = await searchParams;
  const nextPath = sanitizeNextPath(sp.next, "/account");
  if (sp.artist && !sp.handoff_failed && (await currentArtist())) redirect("/api/artist-portal/enter");
  const me = await currentCustomer();
  if (!me || sp.artist)
    return (
      <div className="container-v max-w-md py-6 md:py-12">
        <AccountAuthCard
          artistMode={!!sp.artist}
          applied={!!sp.applied}
          devLogin={devLoginEnabled()}
          googleEnabled={googleAuthConfigured()}
          redirectTo={nextPath}
          initialAuthError={sp.auth_message || sp.auth_error}
          initialArtistError={sp.artist_error ? { reason: sp.artist_error, email: sp.email ?? null } : undefined}
        />
      </div>
    );
  if (sp.next && nextPath !== "/account") redirect(nextPath);
  const q = (sp.q ?? "").trim().slice(0, 60);
  const db = await getDb();
  const params: unknown[] = [me.id, UPCOMING];
  let search = "";
  if (q) {
    params.push(`%${q}%`);
    search = ` AND (b.code ILIKE $3 OR COALESCE(bg.code, '') ILIKE $3 OR d.name ILIKE $3 OR l.name ILIKE $3 OR b.address_line ILIKE $3)`;
  }
  type BookingRow = {
    id: string;
    code: string;
    group_code: string | null;
    status: BookingStatus;
    starts_at: string;
    design: string;
    total_paise: number;
    locality: string;
    artist: string | null;
    photo: string | null;
    can_rate: boolean;
    is_upcoming: boolean;
  };
  const [rows, counts] = await Promise.all([
    db.query<BookingRow>(
      `SELECT b.id, b.code, bg.code AS group_code, b.status, b.starts_at, d.name AS design, b.total_paise, l.name AS locality, a.name AS artist,
              ((${REVIEW_ALLOWED_SQL}) AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id)) AS can_rate,
              (SELECT p.url FROM design_photos p WHERE p.design_id = d.id ORDER BY p.sort LIMIT 1) AS photo,
              (b.status = ANY($2::text[]) AND b.starts_at > now() - interval '6 hours') AS is_upcoming
       FROM bookings b JOIN designs d ON d.id = b.design_id JOIN localities l ON l.id = b.locality_id LEFT JOIN artists a ON a.id = b.artist_id LEFT JOIN booking_groups bg ON bg.id = b.group_id
       WHERE b.customer_id = $1 AND b.status <> 'expired'${search}
       ORDER BY b.starts_at DESC LIMIT 100`,
      params,
    ),
    db.query<{ tickets: number }>(
      `SELECT (SELECT count(*)::int FROM support_tickets WHERE customer_id = $1 AND status = 'awaiting_reply') AS tickets`,
      [me.id],
    ),
  ]);

  const upcomingRows = rows.filter((r) => r.is_upcoming).sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
  const pastRows = rows.filter((r) => !r.is_upcoming);

  const renderList = (list: BookingRow[]) => (
    <ul className="mt-3 space-y-3">
      {list.map((b) => (
        <li key={b.id} className="space-y-1">
          <Link href={`/booking/${bookingAccessToken(b.id)}`} className="card flex items-start gap-3 p-3 hover:border-rose sm:items-center sm:gap-4 sm:p-4">
            {b.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.photo} alt="" loading="lazy" className="h-16 w-16 flex-none rounded-[var(--radius-sm)] object-cover sm:h-20 sm:w-20" />
            ) : (
              <span className="grid h-16 w-16 flex-none place-items-center rounded-[var(--radius-sm)] bg-blush text-center text-xs font-semibold text-plum sm:h-20 sm:w-20">
                {formatIstDate(b.starts_at).split(" ").slice(0, 2).join(" ")}
              </span>
            )}
            <span className="min-w-0 flex-1 space-y-1">
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0 truncate font-semibold text-plum-ink">{b.design}</span>
                <span className="flex-none text-sm font-semibold text-plum">{formatPaise(b.total_paise)}</span>
              </span>
              <span className="block text-xs sm:text-sm text-muted">
                {formatIstDate(b.starts_at)}, {formatIstTime(b.starts_at)} · {b.locality}
              </span>
              <span className="block text-xs text-muted break-words">
                {b.code}
                {b.group_code ? ` · Order ${b.group_code}` : ""}
                {b.artist ? ` · ${b.artist}` : ""}
              </span>
              <span className={`inline-block rounded-full px-2.5 py-0.5 text-[0.7rem] font-semibold ${tone(b.status)}`}>
                {customerStatusLabel(b.status)}
              </span>
            </span>
          </Link>
          {b.can_rate && (
            <Link href={`/review/${bookingAccessToken(b.id)}`} className="flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-gold/20 text-sm font-semibold text-henna">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none" className="text-gold" aria-hidden>
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
              <span>Rate {b.artist ? b.artist.split(" ")[0] : "your artist"}</span>
            </Link>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <AccountShell customer={me} tab="bookings" badge={{ support: counts[0].tickets }}>
      {sp.applied && (
        <div className="mb-4 rounded-[var(--radius-md)] border border-success/30 bg-[#eef6f1] p-4 text-sm" role="status">
          <p className="font-semibold text-success">Artist application received</p>
          <p className="mt-1 text-plum-ink">
            Our team is verifying your details. Your normal user profile stays untouched, and you can check your status anytime in the Artist portal.
          </p>
        </div>
      )}
      <form role="search" className="flex w-full min-w-0 gap-2" action="/account">
        <label htmlFor="bq" className="sr-only">
          Search bookings
        </label>
        <input id="bq" name="q" type="search" enterKeyHint="search" defaultValue={q} placeholder="Booking ID, design or area" className="input min-h-10 min-w-0 flex-1 py-2" />
        <button className="btn btn-secondary btn-sm flex-none">Search</button>
      </form>

      <section className="mt-5">
        <h2 className="text-xl text-plum">Upcoming bookings</h2>
        {upcomingRows.length > 0 ? (
          renderList(upcomingRows)
        ) : (
          <div className="mt-3 card p-6 text-center text-muted">
            {q ? (
              <>No upcoming bookings match “{q}”.</>
            ) : (
              <>
                No upcoming bookings.{" "}
                <Link href="/designs" className="link">
                  Choose a design
                </Link>
                .
              </>
            )}
          </div>
        )}
      </section>

      {(pastRows.length > 0 || !!q) && (
        <section className="mt-8">
          <h2 className="text-xl text-plum">Past bookings</h2>
          {pastRows.length > 0 ? (
            renderList(pastRows)
          ) : (
            <div className="mt-3 card p-6 text-center text-muted">No past bookings match “{q}”.</div>
          )}
        </section>
      )}
      <p className="mt-6 text-sm text-muted">
        Need help with a booking?{" "}
        <Link href="/account/support" className="link">
          Raise a support ticket
        </Link>
      </p>
    </AccountShell>
  );
}

export default function AccountPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <Suspense fallback={<AdaptiveSkeleton variant="account" />}>
      <Account searchParams={searchParams} />
    </Suspense>
  );
}
