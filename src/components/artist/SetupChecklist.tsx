"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export interface ChecklistStep {
  key: string;
  label: string;
  done: boolean;
  href: string;
}

export interface ChecklistData {
  steps: ChecklistStep[];
  done: number;
  total: number;
}

/** Setup checklist shown on the artist portal home; dismissing hides it for the current view and it reappears on revisit. */
export function SetupChecklist({
  o,
  title,
  note,
  className = "",
}: {
  o: ChecklistData;
  title: string;
  note?: string;
  className?: string;
}) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setDismissed(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  if (dismissed) return null;

  const pct = o.total > 0 ? Math.round((o.done / o.total) * 100) : 0;
  return (
    <div className={className}>
      <section className="card p-5" aria-labelledby="setup-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="setup-title" className="text-2xl">
            {title}
          </h2>
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-semibold text-plum tabular-nums">
              {o.done}/{o.total}
            </span>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="grid h-7 w-7 place-items-center rounded-full bg-blush/60 text-plum transition-colors hover:bg-blush hover:text-plum-ink active:scale-95"
              aria-label="Hide checklist"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-blush" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Setup progress">
          <div className="h-full rounded-full bg-plum transition-all" style={{ width: `${pct}%` }} />
        </div>
        <ol className="mt-4 divide-y hairline">
          {o.steps.map((s, i) => (
            <li key={s.key}>
              <Link href={s.href} className="flex min-h-12 items-center gap-3 py-2">
                <span
                  className={`grid h-7 w-7 flex-none place-items-center rounded-full text-xs font-bold ${s.done ? "bg-success text-ivory" : "border border-plum/30 text-plum"}`}
                  aria-hidden
                >
                  {s.done ? (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  ) : (
                    i + 1
                  )}
                </span>
                <span className={`flex-1 text-sm ${s.done ? "text-muted line-through" : "font-semibold text-plum-ink"}`}>{s.label}</span>
                {!s.done && (
                  <span className="text-plum" aria-hidden>
                    →
                  </span>
                )}
                <span className="sr-only">{s.done ? "done" : "to do"}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
      {note && <p className="mt-2 text-xs text-muted">{note}</p>}
    </div>
  );
}
