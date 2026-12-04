import Link from "next/link";
import type { Customer } from "@/server/customer-auth";
import { currentArtist, type ArtistStatus } from "@/server/artist-auth";
import { formatPhone } from "@/lib/format";
import { LogoutButton } from "./LogoutButton";

const TABS = [
  { key: "bookings", href: "/account", label: "Bookings" },
  { key: "addresses", href: "/account/addresses", label: "Addresses" },
] as const;

export type AccountTab = "bookings" | "addresses" | "support" | "profile";

const GENDER_LABEL: Record<string, string> = {
  female: "Female",
  male: "Male",
  non_binary: "Non-binary",
  prefer_not_to_say: "Prefer not to say",
};

const ARTIST_STATUS_BADGE: Record<ArtistStatus, { label: string; tone: string }> = {
  active: { label: "Verified", tone: "bg-[#e6f2ea] text-success" },
  pending: { label: "Pending review", tone: "bg-gold/25 text-henna" },
  suspended: { label: "Paused", tone: "bg-[#f6e3e3] text-danger" },
  rejected: { label: "Not approved", tone: "bg-[#f6e3e3] text-danger" },
};

/** Customer account frame: who is signed in, Bookings/Addresses tabs, and Artist portal access when applicable. */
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
  const initial = (customer.name || customer.email || "?").trim().charAt(0).toUpperCase();
  const statusInfo = artist ? ARTIST_STATUS_BADGE[artist.status] : null;
  const genderText = customer.gender ? GENDER_LABEL[customer.gender] ?? null : null;
  const metaLine = [customer.phone ? formatPhone(customer.phone) : null, customer.email, genderText].filter(Boolean).join(" · ");

  return (
    <div className="container-v max-w-3xl pt-5 pb-10 md:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3.5 sm:gap-4">
          <Link
            href="/account/profile"
            title="Edit profile"
            aria-label="Edit profile"
            className="grid h-14 w-14 flex-none place-items-center rounded-full bg-plum font-display text-2xl text-ivory transition-opacity hover:opacity-90"
          >
            {initial}
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[1.75rem] leading-tight sm:text-3xl md:text-4xl">{customer.name || "My account"}</h1>
              <Link
                href="/account/profile"
                aria-label="Edit profile, phone and email"
                title="Edit profile, phone & email"
                className="grid h-8 w-8 flex-none place-items-center rounded-full border hairline bg-white text-plum transition-colors hover:bg-blush/50"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
              </Link>
            </div>
            {metaLine && <p className="mt-0.5 truncate text-xs sm:text-sm text-muted">{metaLine}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          {artist && statusInfo && (
            <a
              href="/api/artist-portal/enter"
              className="inline-flex min-h-11 flex-1 items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-plum/25 bg-white px-4 py-2 text-sm font-semibold text-plum shadow-2xs transition-colors hover:border-plum hover:bg-blush/35 sm:flex-initial sm:justify-start"
            >
              <span className="inline-flex items-center gap-2">
                <span>Artist portal</span>
                <span className={`rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${statusInfo.tone}`}>{statusInfo.label}</span>
              </span>
              <span className="text-xs text-muted sm:hidden" aria-hidden>→</span>
            </a>
          )}
          <LogoutButton className={artist && statusInfo ? "min-h-11" : ""} />
        </div>
      </div>
      <nav className="mt-5 grid grid-cols-2 gap-1 rounded-[var(--radius-md)] bg-blush p-1" aria-label="My account">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-current={tab === t.key ? "page" : undefined}
            className={`relative flex min-h-11 items-center justify-center rounded-[var(--radius-sm)] px-2 text-sm font-semibold ${tab === t.key ? "bg-white text-plum shadow-sm" : "text-muted"}`}
          >
            {t.label}
            {!!badge[t.key] && <span className="ml-1.5 rounded-full bg-rose-deep px-1.5 text-[0.68rem] leading-5 text-ivory">{badge[t.key]}</span>}
          </Link>
        ))}
      </nav>
      <div className="mt-6">{children}</div>
    </div>
  );
}
