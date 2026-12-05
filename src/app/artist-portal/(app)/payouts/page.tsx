import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireArtist } from "@/server/artist-auth";
import { getDb } from "@/server/db";
import { artistBalance, marginFor } from "@/server/ledger";
import { cachedSettings } from "@/server/cached";
import { Badge, PageHeader, StatTile } from "@/components/artist/ui";
import { BankAndPayoutManager } from "@/components/artist/BankAndPayoutManager";
import { requestPayoutAction, saveBankAction } from "../../actions";
import { formatPaise } from "@/lib/money";
import { formatIstDate } from "@/lib/time";
import { percentFromBp } from "@/lib/format";
import { AdaptiveSkeleton } from "@/components/artist/AdaptiveSkeleton";

export const metadata: Metadata = { title: "Payouts" };

const PAYOUT = { requested: ["Requested", "warning"], approved: ["Approved — sending", "warning"], paid: ["Paid", "success"], rejected: ["Rejected", "danger"] } as const;

async function Payouts() {
  await connection();
  const a = await requireArtist();
  const db = await getDb();
  const [bal, bank, payouts, ledger, settings, marginBp] = await Promise.all([
    artistBalance(db, a.id),
    db.query<{ holder_name: string; account_last4: string; ifsc: string; bank_name: string; upi_id: string | null; updated_at: string; verified_at: string | null }>(
      `SELECT holder_name, account_last4, ifsc, bank_name, upi_id, updated_at, verified_at FROM artist_bank_accounts WHERE artist_id = $1`,
      [a.id],
    ),
    db.query<{ id: string; amount_paise: number; status: keyof typeof PAYOUT; reference: string | null; admin_note: string | null; requested_at: string; processed_at: string | null }>(
      `SELECT id, amount_paise, status, reference, admin_note, requested_at, processed_at FROM payout_requests WHERE artist_id = $1 ORDER BY requested_at DESC LIMIT 50`,
      [a.id],
    ),
    db.query<{ id: string; kind: string; amount_paise: number; gross_paise: number; margin_paise: number; advance_paise: number; cash_paise: number; note: string; created_at: string; code: string | null }>(
      `SELECT l.id::text, l.kind, l.amount_paise, l.gross_paise, l.margin_paise, l.advance_paise, l.cash_paise, l.note, l.created_at, b.code
       FROM artist_ledger l LEFT JOIN bookings b ON b.id = l.booking_id WHERE l.artist_id = $1 ORDER BY l.created_at DESC, l.id DESC LIMIT 100`,
      [a.id],
    ),
    cachedSettings(),
    marginFor(db, a.id),
  ]);
  const b = bank[0];
  const open = payouts.find((p) => p.status === "requested" || p.status === "approved");
  const canRequest = a.status === "active" && !!b && !open && bal.available_paise >= settings.payout_min_paise;
  return (
    <>
      <PageHeader title="Payouts" back={{ href: "/artist-portal", label: "Home" }} subtitle="Your earnings, withdrawals and bank account." />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile tone="plum" label="Available to withdraw" value={formatPaise(Math.max(0, bal.available_paise))} hint={bal.available_paise < 0 ? `You owe ${formatPaise(-bal.available_paise)} (settled from future advances)` : `Minimum payout ${formatPaise(settings.payout_min_paise)}`} />
        <StatTile label="Cash collected (by you)" value={formatPaise(bal.cash_collected_paise)} hint="collected at door on completed orders" />
        <StatTile label="Total order value" value={formatPaise(bal.lifetime_gross_paise)} hint={`Online paid: ${formatPaise(Math.max(0, bal.lifetime_gross_paise - bal.cash_collected_paise))}`} />
        <StatTile label="In progress" value={formatPaise(bal.pending_payout_paise)} hint="requested, not yet paid" />
        <StatTile label="Paid to your bank" value={formatPaise(bal.paid_out_paise)} hint="all time" />
        <StatTile label="Your total earnings" value={formatPaise(bal.lifetime_net_paise)} hint={`wallet + cash (after ${percentFromBp(marginBp)} fee)`} />
      </div>

      <details className="mt-3 rounded-[var(--radius-md)] bg-blush/60 p-4 text-sm">
        <summary className="cursor-pointer font-semibold text-plum">How your earnings work</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-plum-ink">
          <li>Customers pay an advance online to VAISHORA and the rest to you in cash after the session.</li>
          <li>When you mark a booking completed, VAISHORA keeps its {percentFromBp(marginBp)} margin on the booking total, and the rest of the advance is added to your balance.</li>
          <li>If the margin is more than the advance, the difference is taken from your next earnings.</li>
          <li>Request a payout any time your balance is at least {formatPaise(settings.payout_min_paise)}. Payouts are usually sent within 2 working days.</li>
        </ul>
      </details>

      <BankAndPayoutManager
        bank={b ?? null}
        openPayout={open}
        availablePaise={bal.available_paise}
        payoutMinPaise={settings.payout_min_paise}
        artistStatus={a.status}
        canRequest={canRequest}
        saveBankAction={saveBankAction}
        requestPayoutAction={requestPayoutAction}
      />

      <section className="mt-8">
        <h2 className="text-2xl">Payout history</h2>
        <ul className="mt-3 space-y-2">
          {payouts.map((p) => {
            const [label, tone] = PAYOUT[p.status];
            return (
              <li key={p.id} className="card p-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-plum-ink tabular-nums">{formatPaise(p.amount_paise)}</span>
                  <Badge tone={tone}>{label}</Badge>
                </div>
                <p className="mt-1 text-muted">
                  Requested {formatIstDate(p.requested_at)}
                  {p.processed_at ? ` · ${p.status === "paid" ? "paid" : "closed"} ${formatIstDate(p.processed_at)}` : ""}
                  {p.reference ? ` · Ref ${p.reference}` : ""}
                </p>
                {p.admin_note && <p className="mt-1">{p.admin_note}</p>}
              </li>
            );
          })}
          {!payouts.length && <li className="text-sm text-muted">No payouts yet.</li>}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-2xl">Earnings activity</h2>
        <ul className="mt-3 divide-y hairline card">
          {ledger.map((l) => (
            <li key={l.id} className="flex items-start justify-between gap-3 p-4 text-sm">
              <div className="min-w-0">
                <p className="font-semibold text-plum-ink">
                  {l.kind === "booking" ? `Booking ${l.code ?? ""}` : l.kind === "payout" ? "Payout requested" : l.kind === "payout_reversal" ? "Payout returned" : "Adjustment"}
                </p>
                <p className="text-muted">
                  {formatIstDate(l.created_at)}
                  {l.kind === "booking" && ` · Order ${formatPaise(l.gross_paise)} · Online ${formatPaise(l.advance_paise)} · Cash ${formatPaise(l.cash_paise)} · Fee ${formatPaise(l.margin_paise)}`}
                  {l.kind === "adjustment" && l.note ? ` · ${l.note}` : ""}
                </p>
              </div>
              <span className={`flex-none font-semibold tabular-nums ${l.amount_paise < 0 ? "text-danger" : "text-success"}`}>
                {l.amount_paise < 0 ? "−" : "+"}
                {formatPaise(Math.abs(l.amount_paise))}
              </span>
            </li>
          ))}
          {!ledger.length && <li className="p-4 text-sm text-muted">Earnings appear here when you complete bookings.</li>}
        </ul>
      </section>
    </>
  );
}

export default function PayoutsPage() {
  return (
    <Suspense fallback={<AdaptiveSkeleton />}>
      <Payouts />
    </Suspense>
  );
}
