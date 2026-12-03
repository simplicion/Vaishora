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

export function ArtistCard({
  artist,
  headingAs = "h3",
  className = "",
}: {
  artist: PublicArtist;
  headingAs?: "h2" | "h3";
  className?: string;
}) {
  const Heading = headingAs;
  return (
    <article
      className={`card relative flex flex-col items-center text-center p-4 sm:p-5 transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 ${
        !artist.is_published ? "border-amber-200 bg-amber-50/20" : ""
      } ${className}`}
    >
      {artist.photo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={artist.photo_url}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-20 w-20 sm:h-24 sm:w-24 flex-none rounded-full object-cover ring-2 ring-plum/10"
        />
      ) : (
        <div
          className="grid h-20 w-20 sm:h-24 sm:w-24 flex-none place-items-center rounded-full bg-blush font-display text-2xl sm:text-3xl text-plum ring-2 ring-plum/10"
          aria-hidden
        >
          {initials(artist.name)}
        </div>
      )}

      <Heading className="mt-3 font-display text-lg sm:text-xl text-plum leading-snug">
        <Link href={`/artists/${artist.slug}`} prefetch={true} className="stretched-link hover:underline">
          {artist.name}
        </Link>
      </Heading>

      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] sm:text-xs">
        {!artist.is_published && (
          <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
            Not taking bookings
          </span>
        )}
        {artist.verified && (
          <span className="inline-flex items-center gap-1 font-semibold text-success">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>Verified</span>
          </span>
        )}
        {artist.is_demo && <span className="sample-badge">Sample profile</span>}
        {artist.rating != null && artist.review_count > 0 && (
          <span className="inline-flex items-center gap-1 font-semibold text-plum">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="none" className="text-gold" aria-hidden>
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
            <span>{artist.rating} ({artist.review_count})</span>
          </span>
        )}
        {artist.experience_years != null && (
          <span className="text-muted">{artist.experience_years} yrs exp</span>
        )}
      </div>

      {artist.bio && <p className="mt-2.5 text-xs sm:text-sm text-muted line-clamp-2">{artist.bio}</p>}

      {artist.specialties?.length > 0 && (
        <div className="mt-2.5 flex w-full flex-nowrap items-center justify-center gap-1 overflow-hidden">
          {artist.specialties.slice(0, 2).map((s) => (
            <span
              key={s}
              className="truncate rounded-full bg-blush/65 px-2 py-0.5 text-[10px] font-medium text-plum-ink/85"
            >
              {s}
            </span>
          ))}
          {artist.specialties.length > 2 && (
            <span className="flex-none rounded-full bg-blush/65 px-1.5 py-0.5 text-[10px] font-medium text-plum-ink/70">
              +{artist.specialties.length - 2}
            </span>
          )}
        </div>
      )}

      <div className="relative z-10 mt-2 hidden sm:flex justify-center">
        <SocialLinks instagram={artist.instagram} facebook={artist.facebook} youtube={artist.youtube} />
      </div>
    </article>
  );
}
