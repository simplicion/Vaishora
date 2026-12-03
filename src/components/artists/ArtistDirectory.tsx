"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { PublicArtist } from "@/server/catalog";
import { initials } from "./ArtistCard";
import { SocialLinks } from "./SocialLinks";
import { smartSearch } from "@/lib/search";
import { getProximityToAreas, HYDERABAD_LOCALITY_COORDS } from "@/lib/geo";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { LocationSearchModal, KNOWN_LOCALITY_COORDS } from "@/components/address/LocationSearchModal";

type Sort = "recommended" | "rating" | "experience" | "nearest" | "name";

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

export function ArtistDirectory({ artists, categories = [] }: { artists: PublicArtist[]; categories?: string[] }) {
  const specialtyOptions = useMemo(
    () => (categories.length ? ["All", ...categories] : SPECIALTY_OPTIONS),
    [categories],
  );
  const [q, setQ] = useState("");
  const [userLocality, setUserLocality] = useState("All Hyderabad");
  const [userCoord, setUserCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [specialty, setSpecialty] = useState("All");
  const [skillLevel, setSkillLevel] = useState<string>("all");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [onlyServed, setOnlyServed] = useState(false);
  const [sort, setSort] = useState<Sort>("recommended");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [locating, setLocating] = useState(false);

  // 1 or 2 nearby locations alongside current locality
  const quickLocations = useMemo(() => {
    const list = ["All Hyderabad", "Near me (GPS)"];
    if (userLocality && !list.includes(userLocality)) {
      list.push(userLocality);
    }
    const suggestions = ["Gachibowli", "Kondapur", "Madhapur"];
    for (const s of suggestions) {
      if (list.length >= 4) break;
      if (!list.includes(s)) list.push(s);
    }
    return list;
  }, [userLocality]);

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

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (specialty !== "All") count++;
    if (skillLevel !== "all") count++;
    if (verifiedOnly) count++;
    if (activeLocality) count++;
    if (onlyServed) count++;
    if (sort !== "recommended") count++;
    return count;
  }, [specialty, skillLevel, verifiedOnly, activeLocality, onlyServed, sort]);

  const hasActiveFilters = activeFilterCount > 0 || q.trim() !== "";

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
    <>
      {/* 1. Search Bar + Filter Trigger Button (Single Row) */}
      <div className="mt-4 flex items-center gap-2 sm:gap-3">
        {/* Search Field */}
        <div className="relative flex-1">
          <svg
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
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
            className="input min-h-11 w-full pl-10 pr-9 text-sm rounded-[var(--radius-sm)] border hairline bg-white focus:bg-white shadow-2xs"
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

        {/* Filter Button (Opens Bottom Sheet) */}
        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          className={`flex h-11 flex-none items-center gap-2 rounded-[var(--radius-sm)] border px-3 sm:px-4 text-xs sm:text-sm font-semibold transition-all ${
            activeFilterCount > 0
              ? "border-plum bg-plum text-ivory shadow-xs"
              : "border-plum/25 bg-white text-plum hover:bg-blush shadow-2xs"
          }`}
          aria-label="Open artist filters bottom sheet"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <line x1="4" y1="21" x2="4" y2="14" />
            <line x1="4" y1="10" x2="4" y2="3" />
            <line x1="12" y1="21" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12" y2="3" />
            <line x1="20" y1="21" x2="20" y2="16" />
            <line x1="20" y1="12" x2="20" y2="3" />
            <line x1="1" y1="14" x2="7" y2="14" />
            <line x1="9" y1="8" x2="15" y2="8" />
            <line x1="17" y1="16" x2="23" y2="16" />
          </svg>
          <span className="hidden min-[380px]:inline">Filters</span>
          {activeFilterCount > 0 && (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ivory text-plum text-[11px] font-bold">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* 2. Quick Filter Tags / Chips Row (Directly Below Search) */}
      <div
        className="scroller scroller-bleed mt-2.5 pb-1 flex items-center gap-1.5"
        role="radiogroup"
        aria-label="Quick artist filters"
      >
        {/* Quick Area Pill */}
        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          className={`chip flex items-center gap-1.5 text-xs whitespace-nowrap ${
            activeLocality ? "!bg-plum !text-ivory font-semibold" : ""
          }`}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
            <circle cx="12" cy="9" r="2.5" />
          </svg>
          <span>{userLocality}</span>
          <span className="text-[10px] opacity-70">▾</span>
        </button>

        {/* Quick Specialty Chips */}
        {specialtyOptions.map((spec) => (
          <button
            key={spec}
            type="button"
            role="radio"
            aria-checked={specialty === spec}
            className={`chip text-xs whitespace-nowrap ${specialty === spec ? "!bg-plum !text-ivory font-semibold" : ""}`}
            onClick={() => setSpecialty(spec)}
          >
            {spec}
          </button>
        ))}

        {/* Verified Quick Pill */}
        <button
          type="button"
          onClick={() => setVerifiedOnly((v) => !v)}
          className={`chip flex items-center gap-1.5 text-xs whitespace-nowrap ${verifiedOnly ? "!bg-plum !text-ivory font-semibold" : ""}`}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>Verified</span>
        </button>

        {/* Clear All Quick Pill if active */}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="chip text-xs whitespace-nowrap text-rose-deep border-rose-300 bg-rose-50 hover:bg-rose-100 gap-1"
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* 3. Results Summary & Sort Dropdown */}
      <div className="mt-3 flex items-center justify-between border-t hairline pt-2.5 text-xs text-muted gap-2">
        <p className="truncate min-w-0 pr-2" aria-live="polite">
          <span className="font-semibold text-plum-ink">{filtered.length}</span> {filtered.length === 1 ? "artist" : "artists"} available
          {activeLocality && ` for ${userLocality}`}
        </p>
        <div className="flex items-center gap-1.5 flex-none whitespace-nowrap">
          <label htmlFor="artist-sort" className="text-muted flex-none whitespace-nowrap">
            Sort:
          </label>
          <select
            id="artist-sort"
            className="input min-h-8 w-auto py-0.5 pl-2 pr-6 text-xs bg-white rounded border hairline flex-none"
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
          >
            <option value="recommended">Recommended</option>
            {activeLocality && <option value="nearest">Distance: nearest first</option>}
            <option value="rating">Highest rated</option>
            <option value="experience">Most experienced</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* 4. Filter Bottom Sheet Modal */}
      <BottomSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Filter Artists"
        subtitle="Find artists matching your event date, locality, style, and verification"
        activeCount={activeFilterCount}
        onReset={clearAllFilters}
        applyLabel={`Show ${filtered.length} ${filtered.length === 1 ? "artist" : "artists"}`}
      >
        {/* Section A: Service Area & Travel */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-plum">1. Your Hyderabad Area</h3>
            <button
              type="button"
              onClick={() => setLocationModalOpen(true)}
              className="text-xs font-semibold text-rose-deep hover:underline"
            >
              Search all areas →
            </button>
          </div>

          {/* Location search trigger button */}
          <button
            type="button"
            onClick={() => setLocationModalOpen(true)}
            className="flex w-full items-center justify-between rounded-lg border hairline bg-white px-3 py-2 text-xs text-plum-ink hover:border-plum shadow-2xs text-left transition-colors"
          >
            <div className="flex items-center gap-2 truncate">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-plum flex-none" aria-hidden>
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
                <circle cx="12" cy="9" r="2.5" />
              </svg>
              <span className="truncate">{userLocality === "All Hyderabad" ? "Search your area or locality in Hyderabad..." : userLocality}</span>
            </div>
            <span className="text-[11px] font-semibold text-rose-deep flex-none ml-2">Change</span>
          </button>

          {/* Single Row Horizontal Scroller for quick & nearby locations */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {quickLocations.map((loc) => {
              const isSelected = userLocality === loc;
              return (
                <button
                  key={loc}
                  type="button"
                  onClick={() => {
                    if (loc === "Near me (GPS)") {
                      detectLocation();
                    } else {
                      setUserLocality(loc);
                      setUserCoord(loc === "All Hyderabad" ? null : (KNOWN_LOCALITY_COORDS[loc] ?? HYDERABAD_LOCALITY_COORDS[loc] ?? null));
                    }
                  }}
                  className={`chip chip-sm flex-none whitespace-nowrap ${
                    isSelected ? "!bg-plum !text-ivory font-semibold shadow-xs" : ""
                  }`}
                >
                  {loc === "Near me (GPS)" && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="flex-none" aria-hidden>
                      <circle cx="12" cy="12" r="10" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                  <span>{loc === "Near me (GPS)" && locating ? "Locating..." : loc}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setLocationModalOpen(true)}
              className="chip chip-sm flex-none whitespace-nowrap border-dashed border-plum/30 text-plum hover:bg-blush"
            >
              + Search more
            </button>
          </div>

          {activeLocality && (
            <label className="flex items-center gap-2 text-xs text-plum-ink cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={onlyServed}
                onChange={(e) => setOnlyServed(e.target.checked)}
                className="h-4 w-4 rounded accent-plum"
              />
              <span>Travels directly to {userLocality} only</span>
            </label>
          )}
        </div>

        {/* Section B: Specialties & Styles (Single Row) */}
        <div className="border-t hairline pt-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-plum">2. Specialty & Style</h3>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {specialtyOptions.map((spec) => {
              const isSelected = specialty === spec;
              return (
                <button
                  key={spec}
                  type="button"
                  onClick={() => setSpecialty(spec)}
                  className={`chip chip-sm flex-none whitespace-nowrap ${
                    isSelected ? "!bg-plum !text-ivory font-semibold shadow-xs" : ""
                  }`}
                >
                  {spec}
                </button>
              );
            })}
          </div>
        </div>

        {/* Section C: Skill Level & Verification */}
        <div className="border-t hairline pt-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-plum">3. Experience & Trust</h3>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-xs font-medium text-plum-ink cursor-pointer">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="h-4 w-4 rounded accent-plum"
              />
              <span>Verified by VAISHORA only (Identity & skills confirmed)</span>
            </label>

            <div>
              <label htmlFor="tier-select" className="text-xs text-muted block mb-1">
                Artist Tier:
              </label>
              <select
                id="tier-select"
                className="input min-h-9 w-full py-1 pl-2.5 pr-8 text-xs bg-white rounded border hairline"
                value={skillLevel}
                onChange={(e) => setSkillLevel(e.target.value)}
              >
                <option value="all">All levels</option>
                <option value="bridal_specialist">Bridal Specialist (8+ years experience)</option>
                <option value="senior">Senior Artist (5+ years experience)</option>
                <option value="standard">Standard verified artist</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section D: Sort Order (Single Row) */}
        <div className="border-t hairline pt-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-plum">4. Sort By</h3>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {[
              { val: "recommended", label: "Recommended" },
              ...(activeLocality ? [{ val: "nearest", label: "Nearest first" }] : []),
              { val: "rating", label: "Highest rated" },
              { val: "experience", label: "Most experienced" },
              { val: "name", label: "Name (A–Z)" },
            ].map((s) => (
              <button
                key={s.val}
                type="button"
                onClick={() => setSort(s.val as Sort)}
                className={`chip chip-sm flex-none whitespace-nowrap ${
                  sort === s.val ? "!bg-plum !text-ivory font-semibold shadow-xs" : ""
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </BottomSheet>

      {/* Location Search Modal */}
      <LocationSearchModal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        onSelect={(loc, coord) => {
          setUserLocality(loc);
          if (loc === "All Hyderabad") {
            setUserCoord(null);
          } else if (coord) {
            setUserCoord(coord);
          } else {
            setUserCoord(KNOWN_LOCALITY_COORDS[loc] ?? HYDERABAD_LOCALITY_COORDS[loc] ?? null);
          }
        }}
        currentLocality={userLocality}
      />

      {/* 5. Artists Grid */}
      {filtered.length ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {filtered.map((a) => (
            <article
              key={a.id}
              className={`card flex flex-col p-3.5 sm:p-5 transition-all duration-300 hover:shadow-md ${
                !a.is_published ? "border-amber-200 bg-amber-50/20" : ""
              }`}
            >
              <div className="flex items-start gap-2.5 sm:gap-3.5">
                {a.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={a.photo_url}
                    alt={a.name}
                    className="h-10 w-10 sm:h-13 sm:w-13 flex-none rounded-full object-cover ring-2 ring-plum/10"
                  />
                ) : (
                  <div className="grid h-10 w-10 sm:h-13 sm:w-13 flex-none place-items-center rounded-full bg-blush font-display text-base sm:text-xl text-plum ring-2 ring-plum/10">
                    {initials(a.name)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-lg sm:text-[1.35rem] text-plum leading-tight truncate">
                    <Link href={`/artists/${a.slug}`} className="hover:underline">
                      {a.name}
                    </Link>
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs">
                    {!a.is_published && (
                      <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        Not taking bookings
                      </span>
                    )}
                    {a.verified && (
                      <span className="inline-flex items-center gap-1 font-semibold text-success">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        <span>Verified</span>
                      </span>
                    )}
                    {a.rating != null && a.review_count > 0 && (
                      <span className="inline-flex items-center gap-1 font-semibold text-plum">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="none" className="text-gold" aria-hidden>
                          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                        </svg>
                        <span>{a.rating} ({a.review_count})</span>
                      </span>
                    )}
                    {a.experience_years != null && (
                      <span className="text-muted">{a.experience_years} yrs exp</span>
                    )}
                  </div>
                  <div className="mt-1 hidden sm:block">
                    <SocialLinks instagram={a.instagram} facebook={a.facebook} youtube={a.youtube} />
                  </div>
                </div>
              </div>

              {a.bio && <p className="mt-3 text-xs sm:text-sm text-muted line-clamp-2 flex-1">{a.bio}</p>}

              {a.specialties?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {a.specialties.slice(0, 3).map((s) => (
                    <span
                      key={s}
                      className="rounded-full bg-blush/60 px-2 py-0.5 text-[11px] sm:text-xs text-plum font-medium"
                    >
                      {s}
                    </span>
                  ))}
                  {a.specialties.length > 3 && (
                    <span className="rounded-full bg-blush/30 px-2 py-0.5 text-[11px] sm:text-xs text-muted">
                      +{a.specialties.length - 3}
                    </span>
                  )}
                </div>
              )}

              <div className="mt-auto pt-3 sm:pt-4">
                <div className="border-t hairline pt-3 flex flex-col gap-1.5 sm:gap-2">
                  <Link
                    href={`/artists/${a.slug}`}
                    className="btn btn-secondary btn-sm w-full justify-center"
                  >
                    View profile
                  </Link>
                  {a.is_published ? (
                    <Link
                      href={`/designs?artist=${a.slug}`}
                      className="btn btn-primary btn-sm w-full justify-center shadow-xs"
                    >
                      Book {a.name.split(" ")[0]}
                    </Link>
                  ) : (
                    <span className="text-[11px] sm:text-xs text-amber-800 bg-amber-50 px-2 py-1.5 rounded text-center font-medium">
                      Bookings paused
                    </span>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-6 card p-8 text-center">
          <p className="font-display text-2xl text-plum">No artists match your criteria</p>
          <p className="mt-2 text-sm text-muted">
            {onlyServed
              ? `No artists directly travel to ${userLocality}. Try unchecking 'Travels to my area only' to see artists across Hyderabad.`
              : "Try adjusting your search query, location or specialty filters."}
          </p>
          <button
            type="button"
            className="btn btn-secondary mt-4"
            onClick={clearAllFilters}
          >
            Clear filters
          </button>
        </div>
      )}
    </>
  );
}
