"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { togglePublishAction } from "@/app/artist-portal/actions";
import type { ArtistStatus } from "@/server/artist-auth";

interface PortalLiveToggleProps {
  status: ArtistStatus;
  isPublished: boolean;
}

/** Compact Live / Unlive profile visibility switch displayed in the artist portal header. */
export function PortalLiveToggle({ status, isPublished }: PortalLiveToggleProps) {
  const [optimisticPublished, setOptimisticPublished] = useOptimistic(
    isPublished,
    (_current: boolean, next: boolean) => next,
  );
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(t);
  }, [error]);

  const isVerified = status === "active";
  const isLive = isVerified && optimisticPublished;

  const disabledReason =
    status === "pending"
      ? "Available after your account is verified"
      : status === "suspended"
        ? "Account paused"
        : status === "rejected"
          ? "Account not approved"
          : undefined;

  const ariaLabel = isVerified
    ? isLive
      ? "Profile status: Live. Switch to unlive."
      : "Profile status: Unlive. Switch to live."
    : `Profile status: Unlive. ${disabledReason}`;

  const handleToggle = () => {
    if (!isVerified || isPending) return;
    const next = !optimisticPublished;
    setError(null);
    startTransition(async () => {
      setOptimisticPublished(next);
      const res = await togglePublishAction(next);
      if (res.error) {
        setError(res.error);
      }
    });
  };

  return (
    <div className="relative">
      <button
        type="button"
        role="switch"
        aria-checked={isLive}
        aria-label={ariaLabel}
        title={disabledReason}
        disabled={!isVerified || isPending}
        onClick={handleToggle}
        className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-plum md:px-3 md:focus-visible:ring-plum md:focus-visible:ring-offset-ivory ${
          !isVerified
            ? "cursor-not-allowed border-white/15 bg-white/8 text-blush/70 opacity-65 md:border-plum/10 md:bg-blush/40 md:text-muted"
            : isLive
              ? "cursor-pointer border-emerald-400/40 bg-emerald-500/18 text-emerald-100 hover:bg-emerald-500/25 md:border-emerald-200 md:bg-emerald-50 md:text-emerald-800 md:hover:bg-emerald-100/70"
              : "cursor-pointer border-white/20 bg-white/10 text-blush hover:bg-white/15 md:border-amber-200 md:bg-amber-50 md:text-amber-800 md:hover:bg-amber-100/70"
        } ${isPending ? "opacity-80" : "active:scale-95"}`}
      >
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span
            className={`h-2 w-2 rounded-full ${
              !isVerified
                ? "bg-blush/50 md:bg-plum/30"
                : isLive
                  ? "bg-emerald-400 md:bg-emerald-500"
                  : "bg-amber-300 md:bg-amber-500"
            }`}
            aria-hidden="true"
          />
          <span>{isLive ? "Live" : "Unlive"}</span>
        </span>
        <span
          aria-hidden="true"
          className={`relative inline-flex h-5 w-9 flex-none items-center rounded-full p-0.5 transition-colors duration-200 ${
            isLive ? "bg-emerald-500" : "bg-white/25 md:bg-plum/20"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[var(--ease-spring)] ${
              isLive ? "translate-x-4" : "translate-x-0"
            }`}
          />
        </span>
      </button>

      {error && (
        <div
          role="alert"
          className="absolute right-0 top-full z-40 mt-2 w-64 rounded-[var(--radius-sm)] border border-danger/25 bg-white p-2.5 text-xs text-danger shadow-lg animate-pop-in"
        >
          {error}
        </div>
      )}
    </div>
  );
}
