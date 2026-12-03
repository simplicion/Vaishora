import Link from "next/link";
import type { Customer } from "@/server/customer-auth";
import { currentArtist, type ArtistStatus } from "@/server/artist-auth";
import { formatPhone } from "@/lib/format";
import { artistPortalHref } from "@/lib/urls";

const TABS = [
  { key: "bookings", href: "/account", label: "Bookings" },
  { key: "addresses", href: "/account/addresses", label: "Addresses" },
  { key: "support", href: "/account/support", label: "Support" },
  { key: "profile", href: "/account/profile", label: "Profile" },
] as const;

export type AccountTab = (typeof TABS)[number]["key"];

const ARTIST_STATUS_BADGE: Record<ArtistStatus, { label: string; tone: string }> = {
  active: { label: "Verified", tone: "bg-[#e6f2ea] text-success" },
  pending: { label: "Pending review", tone: "bg-gold/25 text-henna" },
  suspended: { label: "Paused", tone: "bg-[#f6e3e3] text-danger" },
  rejected: { label: "Not approved", tone: "bg-[#f6e3e3] text-danger" },
};

/** Customer account frame: who is signed in, four user tabs, and Artist portal access when applicable. */
export async function AccountShell({
  customer,
  tab,
  children,
  badge = {},
}: {
  customer: Customer;
  tab: AccountTab;
  children: React.ReactNode;
  badge?: Partial<Record<AccountTab, number>>;
}) {
  const artist = await currentArtist();
  const artistHref = artistPortalHref();
  const initial = (customer.name || customer.email || "?").trim().charAt(0).toUpperCase();
  const statusInfo = artist ? ARTIST_STATUS_BADGE[artist.status] : null;

  return (
    <div className="container-v max-w-3xl pt-5 pb-10 md:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className="grid h-14 w-14 flex-none place-items-center rounded-full bg-plum font-display text-2xl text-ivory" aria-hidden>
            {initial}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-[2rem] leading-tight md:text-4xl">{customer.name || "My account"}</h1>
            <p className="truncate text-sm text-muted">{[customer.phone ? formatPhone(customer.phone) : null, customer.email].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        {artist && statusInfo && (
          <a
            href={artistHref}
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] border border-plum/25 bg-white px-4 py-2 text-sm font-semibold text-plum shadow-2xs transition-colors hover:border-plum hover:bg-blush/35"
          >
            <span>Artist portal</span>
            <span className={`rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${statusInfo.tone}`}>{statusInfo.label}</span>
          </a>
        )}
      </div>
      <nav className="mt-5 grid grid-cols-4 gap-1 rounded-[var(--radius-md)] bg-blush p-1" aria-label="My account">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-current={tab === t.key ? "page" : undefined}
            className={`relative flex min-h-11 items-center justify-center rounded-[var(--radius-sm)] px-1 text-[0.82rem] font-semibold sm:text-sm ${tab === t.key ? "bg-white text-plum shadow-sm" : "text-muted"}`}
          >
            {t.label}
            {!!badge[t.key] && <span className="ml-1 rounded-full bg-rose-deep px-1.5 text-[0.68rem] leading-5 text-ivory">{badge[t.key]}</span>}
          </Link>
        ))}
      </nav>
      {artist && statusInfo && (
        <a
          href={artistHref}
          className="mt-2.5 flex items-center justify-between gap-3 rounded-[var(--radius-md)] border hairline bg-white px-4 py-2.5 text-sm font-semibold text-plum transition-colors hover:border-rose hover:bg-blush/25"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="truncate">Artist portal</span>
            <span className={`rounded-full px-2 py-0.5 text-[0.68rem] font-semibold ${statusInfo.tone}`}>{statusInfo.label}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-plum-ink">
            <span>Manage artist workspace</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </span>
        </a>
      )}
      <div className="mt-6">{children}</div>
    </div>
  );
}
