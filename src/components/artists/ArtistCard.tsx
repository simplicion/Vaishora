import Link from "next/link";
import type { PublicArtist } from "@/server/catalog";
import { SocialLinks } from "./SocialLinks";

export function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function ArtistCard({ artist, className = "" }: { artist: PublicArtist; className?: string }) {
  return (
    <article className={`card card-interactive flex flex-col overflow-hidden ${className}`}>
      <div className="grid grid-cols-3 gap-px bg-[var(--color-line)]">
        {artist.portfolio.slice(0, 3).map((p, i) => (
          <div key={i} className="aspect-square bg-blush/70">
            <div className="henna-mask h-full w-full" style={{ WebkitMaskImage: `url(${p.image_url})`, maskImage: `url(${p.image_url})` }} role="img" aria-label={p.caption || "Portfolio artwork"} />
          </div>
        ))}
        {artist.portfolio.length === 0 && <div className="col-span-3 aspect-[3/1] bg-blush/70" />}
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <div className="flex items-start justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {artist.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={artist.photo_url} alt="" loading="lazy" decoding="async" className="h-9 w-9 sm:h-11 sm:w-11 flex-none rounded-full object-cover" />
            ) : (
              <span className="grid h-9 w-9 sm:h-11 sm:w-11 flex-none place-items-center rounded-full bg-plum font-display text-sm sm:text-base text-ivory" aria-hidden>
                {initials(artist.name)}
              </span>
            )}
            <div className="min-w-0">
              <h3 className="truncate text-[1.05rem] sm:text-[1.25rem] leading-tight">{artist.name}</h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs">
                {!artist.is_published && (
                  <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    Not taking bookings
                  </span>
                )}
                {artist.verified && <span className="font-semibold text-success">Verified</span>}
                {artist.is_demo && <span className="sample-badge">Sample profile</span>}
                {artist.rating != null && artist.review_count > 0 && (
                  <span className="inline-flex items-center gap-1 text-muted">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="none" className="text-gold" aria-hidden>
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                    <span>{artist.rating} ({artist.review_count})</span>
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="hidden sm:block flex-none">
            <SocialLinks instagram={artist.instagram} facebook={artist.facebook} youtube={artist.youtube} />
          </div>
        </div>
        {artist.specialties.length > 0 && (
          <p className="mt-2.5 sm:mt-3 text-xs sm:text-sm text-plum-ink line-clamp-2">{artist.specialties.slice(0, 4).join(", ")}</p>
        )}
        {artist.experience_years != null && (
          <p className="mt-0.5 text-xs sm:text-sm text-muted">{artist.experience_years} years of experience</p>
        )}
        {artist.localities.length > 0 && (
          <p className="mt-1 text-xs sm:text-sm text-muted line-clamp-1">
            {artist.localities.slice(0, 3).join(", ")}
            {artist.localities.length > 3 ? ` +${artist.localities.length - 3} more` : ""}
          </p>
        )}
        <div className="mt-auto pt-3 sm:pt-4">
          <Link href={`/artists/${artist.slug}`} className="btn btn-secondary btn-sm w-full justify-center">
            View profile
          </Link>
        </div>
      </div>
    </article>
  );
}
