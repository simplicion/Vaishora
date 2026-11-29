"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { PublicArtist } from "@/server/catalog";
import { initials } from "./ArtistCard";
import { SocialLinks } from "./SocialLinks";
import { smartSearch } from "@/lib/search";
import { getProximityToAreas, HYDERABAD_LOCALITY_COORDS } from "@/lib/geo";

type Sort = "recommended" | "rating" | "experience" | "nearest" | "name";

const POPULAR_LOCALITIES = [
  "All Hyderabad",
  "Kondapur",
  "Gachibowli",
  "Madhapur",
  "Hitech City",
  "Jubilee Hills",
  "Banjara Hills",
  "Kukatpally",
  "Miyapur",
  "Begumpet",
  "Secunderabad",
  "Dilsukhnagar",
  "Mehdipatnam",
];

const SPECIALTY_OPTIONS = [
  "All",
  "Bridal",
  "Arabic",
  "Indian Traditional",
  "Mandala",
  "Floral",
  "Minimal",
  "Engagement",
  "Feet",
];

export function ArtistDirectory({ artists }: { artists: PublicArtist[] }) {
  const [q, setQ] = useState("");
  const [userLocality, setUserLocality] = useState("All Hyderabad");
  const [userCoord, setUserCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [specialty, setSpecialty] = useState("All");
  const [skillLevel, setSkillLevel] = useState<string>("all");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [onlyServed, setOnlyServed] = useState(false);
  const [sort, setSort] = useState<Sort>("recommended");
  const [locDropdownOpen, setLocDropdownOpen] = useState(false);
  const [locating, setLocating] = useState(false);

  const activeLocality = userLocality === "All Hyderabad" ? null : userLocality;

  // Use GPS location
  function detectLocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoord({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setUserLocality("Near me (GPS)");
        setLocating(false);
        setLocDropdownOpen(false);
      },
      () => setLocating(false),
      { timeout: 8000 }
    );
  }

  const filtered = useMemo(() => {
    // 1. Smart Search across name, bio, specialties, localities
    let list = smartSearch(artists, q, [
      { get: (a) => a.name, weight: 3.0 },
      { get: (a) => a.specialties, weight: 2.0 },
      { get: (a) => a.localities, weight: 2.0 },
      { get: (a) => a.bio, weight: 1.0 },
      { get: (a) => a.skill_level, weight: 1.0 },
    ]);

    // 2. Specialty Filter
    if (specialty !== "All") {
      list = list.filter((a) =>
        a.specialties.some((s) => s.toLowerCase() === specialty.toLowerCase())
      );
    }

    // 3. Skill Level Filter
    if (skillLevel !== "all") {
      list = list.filter((a) => a.skill_level === skillLevel);
    }

    // 4. Verified Only
    if (verifiedOnly) {
      list = list.filter((a) => a.verified);
    }

    // 5. Location / Serving Filter
    if (activeLocality || userCoord) {
      if (onlyServed) {
        list = list.filter((a) => {
          const prox = getProximityToAreas(activeLocality, userCoord, a.localities || []);
          return prox.exactMatch;
        });
      }
    }

    // 6. Sorting
    const sorters: Record<Sort, (a: PublicArtist, b: PublicArtist) => number> = {
      recommended: (a, b) => (b.verified ? 1 : 0) - (a.verified ? 1 : 0) || (b.rating ?? 0) - (a.rating ?? 0),
      rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.review_count ?? 0) - (a.review_count ?? 0),
      experience: (a, b) => (b.experience_years ?? 0) - (a.experience_years ?? 0),
      nearest: (a, b) => {
        const proxA = getProximityToAreas(activeLocality, userCoord, a.localities || []);
        const proxB = getProximityToAreas(activeLocality, userCoord, b.localities || []);
        return (proxA.minKm ?? 999) - (proxB.minKm ?? 999);
      },
      name: (a, b) => a.name.localeCompare(b.name),
    };

    return [...list].sort(sorters[sort]);
  }, [artists, q, specialty, skillLevel, verifiedOnly, activeLocality, userCoord, onlyServed, sort]);

  const hasActiveFilters =
    q.trim() !== "" ||
    specialty !== "All" ||
    skillLevel !== "all" ||
    verifiedOnly ||
    activeLocality !== null ||
    onlyServed;

  function clearAllFilters() {
    setQ("");
    setSpecialty("All");
    setSkillLevel("all");
    setVerifiedOnly(false);
    setUserLocality("All Hyderabad");
    setUserCoord(null);
    setOnlyServed(false);
    setSort("recommended");
  }

  return (
    <div className="mt-6 space-y-4">
      {/* Location Bar & Delivering To */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-plum/10 bg-blush/40 p-3 text-xs sm:text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 font-semibold text-plum-ink">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              className="text-rose-deep"
              aria-hidden
            >
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <span>Your area:</span>
          </span>

          <div className="relative">
            <button
              type="button"
              onClick={() => setLocDropdownOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full border border-plum/25 bg-white px-3 py-1 font-medium text-plum shadow-2xs hover:border-plum"
            >
              <span>{userLocality}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {locDropdownOpen && (
              <div className="absolute left-0 top-full z-30 mt-1.5 w-64 rounded-[var(--radius-md)] border hairline bg-white p-2 shadow-xl">
                <button
                  type="button"
                  onClick={detectLocation}
                  disabled={locating}
                  className="flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-left text-xs font-semibold text-rose-deep hover:bg-blush"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                  </svg>
                  <span>{locating ? "Locating..." : "Use current location (GPS)"}</span>
                </button>
                <div className="my-1.5 border-t hairline" />
                <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Choose Hyderabad Area
                </p>
                <div className="max-h-48 overflow-y-auto space-y-0.5">
                  {POPULAR_LOCALITIES.map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => {
                        setUserLocality(loc);
                        setUserCoord(loc === "All Hyderabad" ? null : HYDERABAD_LOCALITY_COORDS[loc] ?? null);
                        setLocDropdownOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-xs ${
                        userLocality === loc ? "bg-plum text-ivory font-semibold" : "hover:bg-blush text-plum-ink"
                      }`}
                    >
                      <span>{loc}</span>
                      {userLocality === loc && <span>✓</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {activeLocality && (
            <label className="flex items-center gap-1.5 text-xs text-muted cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyServed}
                onChange={(e) => setOnlyServed(e.target.checked)}
                className="h-4 w-4 rounded accent-plum"
              />
              <span>Travels to my area only</span>
            </label>
          )}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-xs font-medium text-rose-deep hover:underline"
          >
            Clear all filters
          </button>
        )}
      </div>

      {/* Search Input Bar */}
      <div className="field sm:max-w-lg">
        <label htmlFor="artist-q" className="sr-only">
          Search artists
        </label>
        <div className="relative">
          <svg
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            id="artist-q"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            className="input pl-10 pr-9 text-sm"
            placeholder="Search artist name, style, area (e.g. Ayesha, bridal, Kondapur)..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-muted hover:text-plum-ink"
              aria-label="Clear search"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Specialty Filter Pills */}
      <div className="scroller scroller-bleed sm:flex-wrap" role="radiogroup" aria-label="Specialty">
        {SPECIALTY_OPTIONS.map((spec) => (
          <button
            key={spec}
            type="button"
            role="radio"
            aria-checked={specialty === spec}
            className="chip text-xs"
            onClick={() => setSpecialty(spec)}
          >
            {spec}
          </button>
        ))}
      </div>

      {/* Controls Bar: Skill Level, Verified, Count & Sort */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t hairline pt-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {/* Skill Level Filter */}
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-muted">Tier:</span>
            <select
              className="input min-h-8 py-1 pl-2 pr-6 text-xs w-auto"
              value={skillLevel}
              onChange={(e) => setSkillLevel(e.target.value)}
            >
              <option value="all">All levels</option>
              <option value="bridal_specialist">Bridal Specialist (8+ yrs)</option>
              <option value="senior">Senior Artist (5+ yrs)</option>
              <option value="standard">Standard</option>
            </select>
          </div>

          {/* Verified toggle */}
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="h-4 w-4 rounded accent-plum"
            />
            <span className="font-medium text-plum-ink">Verified only ✓</span>
          </label>
        </div>

        {/* Count & Sorting */}
        <div className="flex items-center gap-3">
          <p className="text-muted" aria-live="polite">
            {filtered.length} {filtered.length === 1 ? "artist" : "artists"}
          </p>
          <div className="flex items-center gap-1.5">
            <label htmlFor="artist-sort" className="text-muted">
              Sort:
            </label>
            <select
              id="artist-sort"
              className="input min-h-8 py-1 pl-2 pr-6 text-xs w-auto"
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
            >
              <option value="recommended">Recommended</option>
              {activeLocality && <option value="nearest">Distance: nearest first</option>}
              <option value="rating">Highest rated</option>
              <option value="experience">Most experienced</option>
              <option value="name">Name (A-Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Artists Grid */}
      {filtered.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 pt-2 stagger-feed">
          {filtered.map((artist) => {
            const hasUserLocation = !!(activeLocality || userCoord);
            const prox = hasUserLocation
              ? getProximityToAreas(activeLocality, userCoord, artist.localities || [])
              : null;

            return (
              <article key={artist.id} className="card card-interactive flex flex-col overflow-hidden">
                {/* Portfolio Preview Strip */}
                <div className="grid grid-cols-3 gap-px bg-[var(--color-line)] relative">
                  {artist.portfolio.slice(0, 3).map((p, i) => (
                    <div key={i} className="aspect-square bg-blush/70">
                      <div
                        className="henna-mask h-full w-full"
                        style={{ WebkitMaskImage: `url(${p.image_url})`, maskImage: `url(${p.image_url})` }}
                        role="img"
                        aria-label={p.caption || "Portfolio artwork"}
                      />
                    </div>
                  ))}
                  {artist.portfolio.length === 0 && <div className="col-span-3 aspect-[3/1] bg-blush/70" />}

                  {/* Proximity Pill on Card Header */}
                  {hasUserLocation && prox && (
                    <div className="absolute top-2 left-2 z-10">
                      {prox.exactMatch ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                          ✓ Travels to your area
                        </span>
                      ) : prox.minKm != null ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-plum-ink shadow-xs backdrop-blur-xs">
                          ~{prox.minKm} km · {prox.nearestArea}
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {artist.photo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={artist.photo_url} alt="" loading="lazy" decoding="async" className="h-12 w-12 rounded-full object-cover" />
                      ) : (
                        <span className="grid h-12 w-12 place-items-center rounded-full bg-plum font-display text-lg text-ivory" aria-hidden>
                          {initials(artist.name)}
                        </span>
                      )}
                      <div className="min-w-0">
                        <h3 className="truncate text-[1.35rem]">{artist.name}</h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {!artist.is_published && (
                            <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Not taking bookings
                            </span>
                          )}
                          {artist.verified && <span className="font-semibold text-success">Verified ✓</span>}
                          {artist.skill_level === "bridal_specialist" && (
                            <span className="rounded bg-rose-deep/10 px-1.5 py-0.5 text-[10px] font-semibold text-rose-deep">
                              Bridal Specialist
                            </span>
                          )}
                          {artist.rating != null && artist.review_count > 0 && (
                            <span className="text-muted">
                              ★ {artist.rating} ({artist.review_count})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <SocialLinks instagram={artist.instagram} facebook={artist.facebook} youtube={artist.youtube} />
                  </div>

                  {artist.specialties.length > 0 && (
                    <p className="mt-2.5 text-xs font-medium text-plum-ink line-clamp-1">
                      {artist.specialties.slice(0, 4).join(" · ")}
                    </p>
                  )}

                  {artist.bio && (
                    <p className="mt-1 text-xs text-muted line-clamp-2">{artist.bio}</p>
                  )}

                  {/* Service Areas Tags */}
                  {artist.localities.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {artist.localities.slice(0, 4).map((loc) => {
                        const isMatch = activeLocality && loc.toLowerCase() === activeLocality.toLowerCase();
                        return (
                          <span
                            key={loc}
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              isMatch ? "bg-emerald-100 text-emerald-800 font-semibold" : "bg-blush/60 text-plum-ink"
                            }`}
                          >
                            {loc}
                          </span>
                        );
                      })}
                      {artist.localities.length > 4 && (
                        <span className="text-[10px] text-muted self-center">
                          +{artist.localities.length - 4} more
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-auto pt-4 flex items-center justify-between">
                    <span className="text-xs text-muted">
                      {artist.experience_years ? `${artist.experience_years} yrs experience` : "Verified artist"}
                    </span>
                    <Link href={`/artists/${artist.slug}`} className="btn btn-secondary btn-sm">
                      View profile
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mt-6 card p-8 text-center">
          <p className="font-display text-2xl text-plum">No artists match</p>
          <p className="mt-2 text-sm text-muted">
            {onlyServed
              ? `No artists directly list ${userLocality} in their profile. Uncheck 'Travels to my area only' to see artists who can travel from nearby areas.`
              : "Try adjusting your search query, specialty or tier filter."}
          </p>
          <button type="button" className="btn btn-secondary mt-4" onClick={clearAllFilters}>
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}
