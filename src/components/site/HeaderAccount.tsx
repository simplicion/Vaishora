"use client";

import Link from "next/link";
import { artistPortalHref } from "@/lib/urls";
import { useSiteAccount } from "./site-account";

const STATUS_BADGE: Record<string, string> = {
  active: "Verified",
  pending: "Pending",
  suspended: "Paused",
  rejected: "Review",
};

/** Header account controls: keeps the user's normal website account link intact and adds Artist portal when applicable. */
export function HeaderAccount({ mobile = false, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  const account = useSiteAccount();
  const customer = account?.customer ?? null;
  const artist = account?.artist ?? null;

  const first = customer?.name?.trim().split(/\s+/)[0];
  const artistHref = artistPortalHref();
  const accountHref = customer ? "/account" : artist ? artistHref : "/account";
  const accountLabel = customer ? first || "Account" : artist ? "Artist portal" : "Log in";

  if (mobile) {
    return (
      <>
        <Link
          href={customer ? "/account" : "/account"}
          onClick={onNavigate}
          className="flex min-h-14 w-full items-center justify-between border-b hairline text-left font-display text-[1.65rem] text-plum"
        >
          <span>{customer ? "My account" : "Sign in / Sign up"}</span>
          <span className="rounded bg-blush px-2.5 py-1 font-sans text-xs font-semibold tracking-wide text-plum-ink uppercase">
            {customer ? first || "Signed in" : "Account"}
          </span>
        </Link>
        {artist && (
          <a
            href={artistHref}
            onClick={onNavigate}
            className="flex min-h-14 w-full items-center justify-between border-b hairline text-left font-display text-[1.65rem] text-plum"
          >
            <span>Artist portal</span>
            <span className="rounded bg-blush px-2.5 py-1 font-sans text-xs font-semibold tracking-wide text-plum-ink uppercase">
              {STATUS_BADGE[artist.status] ?? artist.status}
            </span>
          </a>
        )}
      </>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5">
      <Link
        href={accountHref}
        className="btn btn-ghost btn-sm inline-flex items-center gap-1.5 px-3 text-sm text-plum"
        title={customer ? `Signed in as ${customer.name || customer.email || customer.phone}` : "Sign in or create a VAISHORA account"}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
        <span className="max-w-28 truncate">{accountLabel}</span>
      </Link>
      {customer && artist && (
        <a
          href={artistHref}
          className="btn btn-secondary btn-sm inline-flex items-center gap-1.5 px-3 text-xs sm:text-sm"
          title="Open your Artist portal"
        >
          <span>Artist portal</span>
        </a>
      )}
    </div>
  );
}
