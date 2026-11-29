"use client";

import { useState } from "react";
import { Drawer } from "@/components/ui/Drawer";
import { ActionForm } from "@/components/admin/ActionForm";
import { formatIstDate } from "@/lib/time";
import type { ActionState } from "@/app/admin/actions";

export interface TimeOffEntry {
  id: string;
  lo: string;
  hi: string;
  reason: string | null;
}

export function TimeOffManager({
  timeOff,
  today,
  maxDate,
  addAction,
  removeAction,
}: {
  timeOff: TimeOffEntry[];
  today: string;
  maxDate: string;
  addAction: (s: ActionState, f: FormData) => Promise<ActionState>;
  removeAction: (s: ActionState, f: FormData) => Promise<ActionState>;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <section className="mt-10" id="time-off">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl text-plum">Days off and holidays</h2>
          <p className="text-xs text-muted sm:text-sm">
            Block dates when you are away. Existing bookings remain unaffected.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="btn btn-secondary btn-sm flex items-center gap-1.5 shadow-xs"
        >
          <span>+</span>
          <span>Add time off</span>
        </button>
      </div>

      {timeOff.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {timeOff.map((t) => {
            const last = new Date(new Date(t.hi).getTime() - 1);
            const same = formatIstDate(t.lo) === formatIstDate(last);
            return (
              <li
                key={t.id}
                className="card flex items-center justify-between gap-3 p-3.5 text-sm transition-all hover:border-plum/30"
              >
                <div>
                  <p className="font-semibold text-plum-ink">
                    {same ? formatIstDate(t.lo) : `${formatIstDate(t.lo)} – ${formatIstDate(last)}`}
                  </p>
                  {t.reason && <p className="text-xs text-muted mt-0.5">{t.reason}</p>}
                </div>
                <ActionForm
                  action={removeAction}
                  submitLabel="Remove"
                  pendingLabel="…"
                  danger
                  className="[&>div]:mt-0"
                >
                  <input type="hidden" name="id" value={t.id} />
                </ActionForm>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="card mt-4 p-6 text-center">
          <p className="font-semibold text-plum-ink">No upcoming days off</p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-muted sm:text-sm">
            Planning a vacation, family function, or time away? Block those dates so customers won&apos;t book you then.
          </p>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="btn btn-secondary btn-sm mt-3.5"
          >
            Block dates
          </button>
        </div>
      )}

      {/* Side drawer on PC, Full screen on mobile */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Block days off or holiday"
        subtitle="Customers will not be offered booking slots during these dates."
        maxWidth="md"
      >
        <ActionForm
          action={addAction}
          submitLabel="Block these days"
          pendingLabel="Saving…"
          onSuccess={() => {
            setTimeout(() => setDrawerOpen(false), 900);
          }}
          className="space-y-4"
        >
          <div className="field">
            <label htmlFor="from">From date</label>
            <input
              id="from"
              name="from"
              type="date"
              required
              min={today}
              max={maxDate}
              defaultValue={today}
              className="input"
            />
          </div>
          <div className="field">
            <label htmlFor="to">To date (inclusive)</label>
            <input
              id="to"
              name="to"
              type="date"
              min={today}
              max={maxDate}
              defaultValue={today}
              className="input"
            />
          </div>
          <div className="field">
            <label htmlFor="reason">
              Note or occasion <span className="font-normal text-muted">(optional)</span>
            </label>
            <input
              id="reason"
              name="reason"
              maxLength={120}
              className="input"
              placeholder="e.g. Family wedding, festival, personal trip"
            />
          </div>
        </ActionForm>
      </Drawer>
    </section>
  );
}
