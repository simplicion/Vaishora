"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { DesignCard } from "./DesignCard";
import type { StudioCategory, StudioDesign } from "./types";
import { smartSearch } from "@/lib/search";
import { getProximityToAreas, HYDERABAD_LOCALITY_COORDS } from "@/lib/geo";

type Sort = "featured" | "nearest" | "price-asc" | "price-desc" | "time";
type PriceBracket = "all" | "under-800" | "800-1500" | "1500-3000" | "3000-plus";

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

export function Catalogue({
  designs,
  categories,
}: {
  designs: StudioDesign[];
  categories: StudioCategory[];
}) {
  const params = useSearchParams();
  const router = useRouter();

  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("featured");
  const [priceBracket, setPriceBracket] = useState<PriceBracket>("all");
  const [userLocality, setUserLocality] = useState<string>("All Hyderabad");
  const [userCoord, setUserCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [onlyServed, setOnlyServed] = useState<boolean>(false);
  const [locDropdownOpen, setLocDropdownOpen] = useState(false);
  const [locating, setLocating] = useState(false);

  const category = params.get("category") ?? "all";

  const setCategory = (c: string) => {
    const sp = new URLSearchParams(params);
    if (c === "all") sp.delete("category");
    else sp.set("category", c);
    router.replace(`/designs${sp.size ? `?${sp}` : ""}`, { scroll: false });
  };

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
      () => {
        setLocating(false);
      },
      { timeout: 8000 }
    );
  }

  // Filtered and sorted list
  const list = useMemo(() => {
    // 1. Smart Fuzzy Search
    let filtered = smartSearch(designs, q, [
      { get: (d) => d.name, weight: 3.0 },
      { get: (d) => d.category_name, weight: 2.0 },
      { get: (d) => d.artist_name, weight: 2.0 },
      { get: (d) => d.description, weight: 1.0 },
      { get: (d) => d.localities, weight: 1.5 },
      { get: (d) => d.complexity, weight: 1.0 },
      { get: (d) => d.region, weight: 1.0 },
    ]);

    // 2. Category Filter
    if (category !== "all") {
      filtered = filtered.filter((d) => d.category_slug === category);
    }

    // 3. Price Filter
    if (priceBracket !== "all") {
      filtered = filtered.filter((d) => {
        const p = d.base_price_paise / 100;
        if (priceBracket === "under-800") return p < 800;
        if (priceBracket === "800-1500") return p >= 800 && p <= 1500;
        if (priceBracket === "1500-3000") return p > 1500 && p <= 3000;
        if (priceBracket === "3000-plus") return p > 3000;
        return true;
      });
    }

    // 4. Location Proximity Filtering
    if (activeLocality || userCoord) {
      if (onlyServed) {
        filtered = filtered.filter((d) => {
          // Platform designs are available anywhere in Hyderabad
          if (!d.artist_name || !d.localities?.length) return true;
          const prox = getProximityToAreas(
            activeLocality,
            userCoord,
            d.localities || [],
            d.service_locations || []
          );
          return prox.exactMatch;
        });
      }
    }

    // 5. Sorting
    const sorters: Record<Sort, (a: StudioDesign, b: StudioDesign) => number> = {
      featured: () => 0,
      nearest: (a, b) => {
        const proxA = getProximityToAreas(
          activeLocality,
          userCoord,
          a.localities || [],
          a.service_locations || []
        );
        const proxB = getProximityToAreas(
          activeLocality,
          userCoord,
          b.localities || [],
          b.service_locations || []
        );
        const distA = proxA.minKm ?? 999;
        const distB = proxB.minKm ?? 999;
        return distA - distB;
      },
      "price-asc": (a, b) => a.base_price_paise - b.base_price_paise,
      "price-desc": (a, b) => b.base_price_paise - a.base_price_paise,
      time: (a, b) => a.duration_minutes - b.duration_minutes,
    };

    return [...filtered].sort(sorters[sort]);
  }, [designs, q, category, priceBracket, activeLocality, userCoord, onlyServed, sort]);

  const used = categories.filter((c) => designs.some((d) => d.category_slug === c.slug));

  const hasActiveFilters =
    q.trim() !== "" ||
    category !== "all" ||
    priceBracket !== "all" ||
    activeLocality !== null ||
    onlyServed;

  function clearAllFilters() {
    setQ("");
    setCategory("all");
    setPriceBracket("all");
    setUserLocality("All Hyderabad");
    setUserCoord(null);
    setOnlyServed(false);
    setSort("featured");
  }

  return (
    <>
      {/* Location Bar & Quick Area Picker */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-plum/10 bg-blush/40 p-3 text-xs sm:text-sm">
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
            <span>Delivering to:</span>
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
              <span>Serves my area only</span>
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
      <div className="field mt-4 sm:mt-5 sm:max-w-lg">
        <label htmlFor="q" className="sr-only">
          Search designs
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
            id="q"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            className="input pl-10 pr-9 text-sm"
            placeholder="Search mandala, floral, bridal, artist, area…"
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

      {/* Category Filter Chips */}
      <div className="scroller scroller-bleed mt-3 sm:flex-wrap" role="radiogroup" aria-label="Category">
        <button
          type="button"
          role="radio"
          aria-checked={category === "all"}
          className="chip"
          onClick={() => setCategory("all")}
        >
          All
        </button>
        {used.map((c) => (
          <button
            key={c.slug}
            type="button"
            role="radio"
            aria-checked={category === c.slug}
            className="chip"
            onClick={() => setCategory(c.slug)}
          >
            {c.name}
          </button>
        ))}
      </div>

      {/* Filter and Sort Control Row */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t hairline pt-3">
        {/* Price Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-muted mr-1">Price:</span>
          {(
            [
              ["all", "All"],
              ["under-800", "< ₹800"],
              ["800-1500", "₹800–1.5k"],
              ["1500-3000", "₹1.5k–3k"],
              ["3000-plus", "₹3k+"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setPriceBracket(val)}
              className={`rounded-full px-2.5 py-1 transition ${
                priceBracket === val
                  ? "bg-plum text-ivory font-semibold shadow-2xs"
                  : "bg-white border hairline text-plum-ink hover:bg-blush"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Count & Sort Selector */}
        <div className="flex items-center gap-3">
          <p className="text-sm text-muted" aria-live="polite">
            {list.length} {list.length === 1 ? "design" : "designs"}
          </p>
          <div className="flex items-center gap-1.5">
            <label htmlFor="sort" className="text-xs text-muted">
              Sort:
            </label>
            <select
              id="sort"
              className="input min-h-9 w-auto py-1 pl-2.5 pr-7 text-xs"
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
            >
              <option value="featured">Recommended</option>
              {activeLocality && <option value="nearest">Distance: nearest first</option>}
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
              <option value="time">Quickest first</option>
            </select>
          </div>
        </div>
      </div>

      {/* Designs Grid */}
      {list.length ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 stagger-feed">
          {list.map((d) => (
            <DesignCard
              key={d.slug}
              design={d}
              userLocality={activeLocality}
              userCoord={userCoord}
            />
          ))}
        </div>
      ) : (
        <div className="mt-6 card p-8 text-center">
          <p className="font-display text-2xl text-plum">No designs match</p>
          <p className="mt-2 text-sm text-muted">
            {onlyServed
              ? `No designs directly serve ${userLocality}. Try unchecking 'Serves my area only' to see nearby artists.`
              : "Try adjusting your search query, price bracket or category."}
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
