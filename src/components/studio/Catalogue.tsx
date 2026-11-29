"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { DesignCard } from "./DesignCard";
import type { StudioCategory, StudioDesign } from "./types";
import { smartSearch } from "@/lib/search";
import { getProximityToAreas, HYDERABAD_LOCALITY_COORDS } from "@/lib/geo";
import { BottomSheet } from "@/components/ui/BottomSheet";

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

const PRICE_OPTIONS: { val: PriceBracket; label: string }[] = [
  { val: "all", label: "All prices" },
  { val: "under-800", label: "< ₹800" },
  { val: "800-1500", label: "₹800–1.5k" },
  { val: "1500-3000", label: "₹1.5k–3k" },
  { val: "3000-plus", label: "₹3k+" },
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
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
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

  const used = useMemo(() => categories.filter((c) => designs.some((d) => d.category_slug === c.slug)), [categories, designs]);

  // Count active filters for badge
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (category !== "all") count++;
    if (priceBracket !== "all") count++;
    if (activeLocality) count++;
    if (onlyServed) count++;
    if (sort !== "featured") count++;
    return count;
  }, [category, priceBracket, activeLocality, onlyServed, sort]);

  const hasActiveFilters = activeFilterCount > 0 || q.trim() !== "";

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
            id="q"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            className="input min-h-11 w-full pl-10 pr-9 text-sm rounded-[var(--radius-sm)] border hairline bg-white focus:bg-white shadow-2xs"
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

        {/* Filter Button (Opens Bottom Sheet) */}
        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          className={`flex h-11 flex-none items-center gap-2 rounded-[var(--radius-sm)] border px-3 sm:px-4 text-xs sm:text-sm font-semibold transition-all ${
            activeFilterCount > 0
              ? "border-plum bg-plum text-ivory shadow-xs"
              : "border-plum/25 bg-white text-plum hover:bg-blush shadow-2xs"
          }`}
          aria-label="Open filter bottom sheet"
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
        aria-label="Quick filters"
      >
        {/* Quick Area Pill */}
        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          className={`chip flex items-center gap-1.5 text-xs whitespace-nowrap ${
            activeLocality ? "!bg-plum !text-ivory font-semibold" : ""
          }`}
        >
          <span>📍</span>
          <span>{userLocality}</span>
          <span className="text-[10px] opacity-70">▾</span>
        </button>

        {/* Quick Category Chips */}
        <button
          type="button"
          role="radio"
          aria-checked={category === "all"}
          className={`chip text-xs whitespace-nowrap ${category === "all" ? "!bg-plum !text-ivory font-semibold" : ""}`}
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
            className={`chip text-xs whitespace-nowrap ${category === c.slug ? "!bg-plum !text-ivory font-semibold" : ""}`}
            onClick={() => setCategory(c.slug)}
          >
            {c.name}
          </button>
        ))}

        {/* Quick Price Chips */}
        {PRICE_OPTIONS.slice(1).map((p) => (
          <button
            key={p.val}
            type="button"
            onClick={() => setPriceBracket(priceBracket === p.val ? "all" : p.val)}
            className={`chip text-xs whitespace-nowrap ${priceBracket === p.val ? "!bg-plum !text-ivory font-semibold" : ""}`}
          >
            {p.label}
          </button>
        ))}

        {/* Clear All Quick Pill if active */}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="chip text-xs whitespace-nowrap text-rose-deep border-rose-300 bg-rose-50 hover:bg-rose-100"
          >
            ✕ Reset
          </button>
        )}
      </div>

      {/* 3. Results Summary & Sort Dropdown */}
      <div className="mt-3 flex items-center justify-between border-t hairline pt-2.5 text-xs text-muted">
        <p aria-live="polite">
          <span className="font-semibold text-plum-ink">{list.length}</span> {list.length === 1 ? "design" : "designs"} available
          {activeLocality && ` in ${userLocality}`}
        </p>
        <div className="flex items-center gap-1.5">
          <label htmlFor="sort-select" className="text-muted">
            Sort:
          </label>
          <select
            id="sort-select"
            className="input min-h-8 w-auto py-0.5 pl-2 pr-6 text-xs bg-white rounded border hairline"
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

      {/* 4. Filter Bottom Sheet Modal */}
      <BottomSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Filter Designs"
        subtitle="Customise your search by area, category, price, and sorting"
        activeCount={activeFilterCount}
        onReset={clearAllFilters}
        applyLabel={`Show ${list.length} ${list.length === 1 ? "design" : "designs"}`}
      >
        {/* Section A: Delivery Location & Proximity */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-plum">1. Delivering to</h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={detectLocation}
              disabled={locating}
              className="flex items-center gap-1.5 rounded-full border border-plum/25 bg-blush/40 px-3 py-1.5 text-xs font-semibold text-plum hover:bg-blush"
            >
              <span>🎯</span>
              <span>{locating ? "Locating..." : "Near me (GPS)"}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {POPULAR_LOCALITIES.map((loc) => {
              const isSelected = userLocality === loc;
              return (
                <button
                  key={loc}
                  type="button"
                  onClick={() => {
                    setUserLocality(loc);
                    setUserCoord(loc === "All Hyderabad" ? null : HYDERABAD_LOCALITY_COORDS[loc] ?? null);
                  }}
                  className={`rounded-full px-3 py-1 text-xs transition-all ${
                    isSelected
                      ? "bg-plum text-ivory font-semibold shadow-xs"
                      : "bg-white border hairline text-plum-ink hover:bg-blush"
                  }`}
                >
                  {loc}
                </button>
              );
            })}
          </div>

          {activeLocality && (
            <label className="mt-2 flex items-center gap-2 text-xs text-plum-ink cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={onlyServed}
                onChange={(e) => setOnlyServed(e.target.checked)}
                className="h-4 w-4 rounded accent-plum"
              />
              <span>Show artists who travel directly to {userLocality} only</span>
            </label>
          )}
        </div>

        {/* Section B: Categories & Styles */}
        <div className="border-t hairline pt-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-plum">2. Design Category</h3>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={`rounded-full px-3 py-1 text-xs transition-all ${
                category === "all"
                  ? "bg-plum text-ivory font-semibold shadow-xs"
                  : "bg-white border hairline text-plum-ink hover:bg-blush"
              }`}
            >
              All Categories
            </button>
            {used.map((c) => {
              const isSelected = category === c.slug;
              return (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => setCategory(c.slug)}
                  className={`rounded-full px-3 py-1 text-xs transition-all ${
                    isSelected
                      ? "bg-plum text-ivory font-semibold shadow-xs"
                      : "bg-white border hairline text-plum-ink hover:bg-blush"
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Section C: Price Bracket */}
        <div className="border-t hairline pt-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-plum">3. Price Range</h3>
          <div className="flex flex-wrap gap-1.5">
            {PRICE_OPTIONS.map((p) => {
              const isSelected = priceBracket === p.val;
              return (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => setPriceBracket(p.val)}
                  className={`rounded-full px-3 py-1 text-xs transition-all ${
                    isSelected
                      ? "bg-plum text-ivory font-semibold shadow-xs"
                      : "bg-white border hairline text-plum-ink hover:bg-blush"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Section D: Sort Order */}
        <div className="border-t hairline pt-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-plum">4. Sort By</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {[
              { val: "featured", label: "Recommended" },
              ...(activeLocality ? [{ val: "nearest", label: "Distance: nearest first" }] : []),
              { val: "price-asc", label: "Price: Low to High" },
              { val: "price-desc", label: "Price: High to Low" },
              { val: "time", label: "Quickest application first" },
            ].map((s) => (
              <label
                key={s.val}
                className={`flex items-center gap-2 p-2.5 rounded-[var(--radius-sm)] border cursor-pointer transition-all ${
                  sort === s.val ? "border-plum bg-blush/40 font-semibold text-plum" : "hairline bg-white hover:bg-blush/20"
                }`}
              >
                <input
                  type="radio"
                  name="bottomsheet-sort"
                  value={s.val}
                  checked={sort === s.val}
                  onChange={() => setSort(s.val as Sort)}
                  className="accent-plum"
                />
                <span>{s.label}</span>
              </label>
            ))}
          </div>
        </div>
      </BottomSheet>

      {/* 5. Designs Grid */}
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
