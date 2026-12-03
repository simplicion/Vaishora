"use client";

import { useState } from "react";
import Link from "next/link";
import { Drawer } from "@/components/ui/Drawer";
import { ActionForm } from "@/components/admin/ActionForm";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { Badge, ticketTone } from "@/components/artist/ui";
import {
  TICKET_CATEGORIES,
  TICKET_CATEGORY_LABEL,
  TICKET_STATUS_LABEL,
  type TicketStatus,
} from "@/lib/support";
import { formatPhone, timeAgo } from "@/lib/format";
import type { ActionState } from "@/app/admin/actions";

export interface TicketSummary {
  id: string;
  code: string;
  subject: string;
  category: (typeof TICKET_CATEGORIES)[number];
  status: TicketStatus;
  updated_at: string;
}

export function SupportTicketManager({
  tickets,
  phone,
  hours,
  artistStatus,
  action,
}: {
  tickets: TicketSummary[];
  phone: string;
  hours?: string;
  artistStatus: string;
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <>
      {phone && (
        <a
          href={`tel:${phone}`}
          className="card mb-6 flex items-center justify-between gap-3 p-4 transition-colors hover:border-plum/30"
        >
          <div>
            <span className="block font-semibold text-plum-ink">Urgent? Call us directly</span>
            <span className="text-sm text-muted">
              {formatPhone(phone)}
              {hours ? ` · ${hours}` : ""}
            </span>
          </div>
          <span className="btn btn-secondary btn-sm">Call</span>
        </a>
      )}

      <section>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl text-plum">Your tickets</h2>
            <p className="text-xs text-muted sm:text-sm">
              Track your open inquiries and team replies.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="btn btn-primary btn-sm flex items-center gap-1.5 shadow-xs"
          >
            <span>+</span>
            <span>Raise a ticket</span>
          </button>
        </div>

        {tickets.length > 0 ? (
          <ul className="mt-4 space-y-2.5">
            {tickets.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/artist-portal/support/${t.id}`}
                  className="card block p-4 transition-all hover:border-plum/40 hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-plum-ink">{t.subject}</p>
                    <Badge tone={ticketTone(t.status)}>{TICKET_STATUS_LABEL[t.status]}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {t.code} · {TICKET_CATEGORY_LABEL[t.category]} · updated {timeAgo(t.updated_at)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="card mt-4 p-8 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-blush text-plum">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22,6 12,13 2,6" />
              </svg>
            </div>
            <p className="mt-3 font-semibold text-plum-ink">No tickets raised yet</p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted sm:text-sm">
              Need assistance with bookings, payments, payouts, or your profile? Our team is here to help.
            </p>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="btn btn-primary btn-sm mt-4"
            >
              Raise your first ticket
            </button>
          </div>
        )}
      </section>

      {/* Side drawer on PC, full screen on mobile */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Raise a support ticket"
        subtitle="Our team replies within one working day"
        maxWidth="lg"
      >
        <ActionForm
          action={action}
          submitLabel="Send ticket"
          pendingLabel="Sending…"
          onSuccess={() => {
            setTimeout(() => setDrawerOpen(false), 900);
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="field">
              <label htmlFor="category">Topic</label>
              <CustomSelect
                id="category"
                name="category"
                defaultValue={artistStatus === "active" ? "booking" : "account"}
                options={TICKET_CATEGORIES.map((c) => ({ value: c, label: TICKET_CATEGORY_LABEL[c] }))}
              />
            </div>
            <div className="field">
              <label htmlFor="priority">How urgent?</label>
              <CustomSelect
                id="priority"
                name="priority"
                defaultValue="normal"
                options={[
                  { value: "low", label: "Not urgent" },
                  { value: "normal", label: "Normal" },
                  { value: "high", label: "High — affects a booking soon" },
                  { value: "urgent", label: "Urgent — booking today" },
                ]}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="subject">Subject</label>
            <input
              id="subject"
              name="subject"
              className="input"
              required
              minLength={5}
              maxLength={120}
              placeholder="e.g. Customer address is incomplete"
            />
          </div>
          <div className="field">
            <label htmlFor="booking_code">
              Booking reference <span className="font-normal text-muted">(optional)</span>
            </label>
            <input
              id="booking_code"
              name="booking_code"
              className="input uppercase"
              maxLength={20}
              placeholder="VSH-XXXXXX"
              autoCapitalize="characters"
              spellCheck={false}
            />
          </div>
          <div className="field">
            <label htmlFor="body">What happened?</label>
            <textarea
              id="body"
              name="body"
              className="input min-h-36"
              required
              minLength={10}
              maxLength={3000}
              placeholder="Describe what happened or what you need help with in detail…"
            />
          </div>
        </ActionForm>
      </Drawer>
    </>
  );
}
