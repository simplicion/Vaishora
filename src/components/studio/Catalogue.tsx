"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { trackMetaEvent } from "@/lib/meta-pixel";
import { DesignCard } from "./DesignCard";
import type { StudioCategory, StudioDesign } from "./types";
import { smartSearch } from "@/lib/search";
import { getProximityToAreas } from "@/lib/geo";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  LocationSearchModal,
  resolveLocalityCoord,
  type LocationOption,
} from "@/components/address/LocationSearchModal";
import {
  buildRealPriceBrackets,
  computeDesignPriceSummary,
  DEFAULT_PRICING_SETTINGS,
  resolveCategorySlug,
  type CategoryBundleRule,
  type CategoryPlacementRate,
  type DesignPriceSummary,
  type PricingRule,
  type PricingSettings,
} from "@/lib/pricing";

type Sort = "featured" | "nearest" | "price-asc" | "price-desc";

function servesLocation(
  design: StudioDesign,
  activeLocality: string | null,
  userCoord: { lat: number; lng: number } | null,
): boolean {
  if (!design.artist_name || !design.localities?.length) return true;
  return getProximityToAreas(
    activeLocality,
    userCoord,
    design.localities || [],
    design.service_locations || [],
  ).exactMatch;
}

export function Catalogue({
  designs,
  categories,
  placementRates = [],
  bundleRules = [],
  pricingRules = [],
  pricingSettings = DEFAULT_PRICING_SETTINGS,
  localities = [],
}: {
  designs: StudioDesign[];
  categories: StudioCategory[];
  placementRates?: CategoryPlacementRate[];
  bundleRules?: CategoryBundleRule[];
  pricingRules?: PricingRule[];
  pricingSettings?: PricingSettings;
  localities?: LocationOption[];
}) {
  const params = useSearchParams();
  const router = useRouter();

  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("featured");
  const [priceBracketId, setPriceBracketId] = useState<string>("all");
  const [userLocality, setUserLocality] = useState<string>("All Hyderabad");
  const [userCoord, setUserCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [onlyServed, setOnlyServed] = useState<boolean>(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const t = window.setTimeout(() => {
      trackMetaEvent("Search", { search_string: term, content_category: "designs" });
    }, 700);
    return () => window.clearTimeout(t);
  }, [q]);

  const rawCategory = params.get("category") ?? "all";
  const category = rawCategory === "all" ? "all" : resolveCategorySlug(rawCategory);
  const artistSlug = params.get("artist") ?? "all";

  const updateUrlParam = (key: string, val: string) => {
    const sp = new URLSearchParams(params);
    if (val === "all") sp.delete(key);
    else sp.set(key, val);
    router.replace(`/designs${sp.size ? `?${sp}` : ""}`, { scroll: false });
  };

  const setCategory = (c: string) => updateUrlParam("category", c);
  const setArtist = (a: string) => updateUrlParam("artist", a);

  const activeLocality = userLocality === "All Hyderabad" ? null : userLocality;

  // Real calculated prices via computeQuote (category placement rates + bundles + rules + settings)
  const priceSummaryById = useMemo(() => {
    const map = new Map<string, DesignPriceSummary>();
    const ctx = { rates: placementRates, bundles: bundleRules };
    for (const d of designs) {
      map.set(
        d.id,
        computeDesignPriceSummary(
          {
            id: d.id,
            name: d.name,
            category_slug: d.category_slug,
            region: d.region,
            pricing_mode: d.pricing_mode,
            base_price_paise: d.base_price_paise,
            duration_minutes: d.duration_minutes,
            supported_placements: d.supported_placements,
          },
          pricingRules,
          pricingSettings,
          ctx,
        ),
      );
    }
    return map;
  }, [designs, placementRates, bundleRules, pricingRules, pricingSettings]);

  const getStartingPrice = (d: StudioDesign) =>
    priceSummaryById.get(d.id)?.startingPaise ?? d.base_price_paise;

  // Dynamic price brackets built strictly from the real calculated prices of existing designs
  const priceBrackets = useMemo(
    () =>
      buildRealPriceBrackets(
        designs.map((d) => priceSummaryById.get(d.id)?.startingPaise ?? d.base_price_paise),
      ),
    [designs, priceSummaryById],
  );

  const activeBracket = useMemo(
    () => priceBrackets.find((b) => b.id === priceBracketId) ?? null,
    [priceBrackets, priceBracketId],
  );

  const hasDistinctPrices = priceBrackets.length > 1;

  const sortOptions = useMemo(
    () => [
      { val: "featured" as const, label: "Recommended" },
      ...(activeLocality || userCoord
        ? [{ val: "nearest" as const, label: "Nearest first" }]
        : []),
      ...(hasDistinctPrices
        ? [
            { val: "price-asc" as const, label: "Price: Low to High" },
            { val: "price-desc" as const, label: "Price: High to Low" },
          ]
        : []),
    ],
    [activeLocality, userCoord, hasDistinctPrices],
  );

  const effectiveSort: Sort = sortOptions.some((o) => o.val === sort) ? sort : "featured";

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
      { timeout: 8000 },
    );
  }

  // 1. Smart fuzzy search (base for all faceted filter counts)
  const searchMatched = useMemo(
    () =>
      smartSearch(designs, q, [
        { get: (d) => d.name, weight: 3.0 },
        { get: (d) => d.category_name, weight: 2.0 },
        { get: (d) => d.artist_name, weight: 2.0 },
        { get: (d) => d.description, weight: 1.0 },
        { get: (d) => d.localities, weight: 1.5 },
        { get: (d) => d.region, weight: 1.0 },
      ]),
    [designs, q],
  );

  // Shared facet predicate
  const matchesFacets = useMemo(() => {
    return (
      d: StudioDesign,
      skip: { category?: boolean; price?: boolean; locality?: boolean; artist?: boolean } = {},
    ) => {
      if (!skip.category && category !== "all" && d.category_slug !== category) return false;
      if (!skip.artist && artistSlug !== "all" && d.artist_slug !== artistSlug) return false;
      if (!skip.price && activeBracket) {
        const p = priceSummaryById.get(d.id)?.startingPaise ?? d.base_price_paise;
        if (p < activeBracket.minPaise || p > activeBracket.maxPaise) return false;
      }
      if (!skip.locality && (activeLocality || userCoord) && onlyServed) {
        if (!servesLocation(d, activeLocality, userCoord)) return false;
      }
      return true;
    };
  }, [category, artistSlug, activeBracket, priceSummaryById, activeLocality, userCoord, onlyServed]);

  // Final sorted list
  const list = useMemo(() => {
    const filtered = searchMatched.filter((d) => matchesFacets(d));
    const sorters: Record<Sort, (a: StudioDesign, b: StudioDesign) => number> = {
      featured: () => 0,
      nearest: (a, b) => {
        const proxA = getProximityToAreas(
          activeLocality,
          userCoord,
          a.localities || [],
          a.service_locations || [],
        );
        const proxB = getProximityToAreas(
          activeLocality,
          userCoord,
          b.localities || [],
          b.service_locations || [],
        );
        return (proxA.minKm ?? 999) - (proxB.minKm ?? 999);
      },
      "price-asc": (a, b) =>
        (priceSummaryById.get(a.id)?.startingPaise ?? a.base_price_paise) -
        (priceSummaryById.get(b.id)?.startingPaise ?? b.base_price_paise),
      "price-desc": (a, b) =>
        (priceSummaryById.get(b.id)?.startingPaise ?? b.base_price_paise) -
        (priceSummaryById.get(a.id)?.startingPaise ?? a.base_price_paise),
    };
    return [...filtered].sort(sorters[effectiveSort]);
  }, [searchMatched, matchesFacets, effectiveSort, activeLocality, userCoord, priceSummaryById]);

  // Categories actually present in the catalogue, plus real faceted counts
  const usedCategories = useMemo(() => {
    const base = searchMatched.filter((d) => matchesFacets(d, { category: true }));
    const countMap = new Map<string, number>();
    for (const d of base) {
      countMap.set(d.category_slug, (countMap.get(d.category_slug) ?? 0) + 1);
    }
    const items = categories.length
      ? categories.filter((c) => designs.some((d) => d.category_slug === c.slug))
      : Array.from(
          new Map(designs.map((d) => [d.category_slug, { slug: d.category_slug, name: d.category_name }])).values(),
        );
    return {
      allCount: base.length,
      items: items.map((c) => ({ ...c, count: countMap.get(c.slug) ?? 0 })),
    };
  }, [categories, designs, searchMatched, matchesFacets]);

  // Real faceted counts per dynamic price bracket
  const priceFacet = useMemo(() => {
    const base = searchMatched.filter((d) => matchesFacets(d, { price: true }));
    const counts = new Map<string, number>();
    for (const b of priceBrackets) counts.set(b.id, 0);
    for (const d of base) {
      const p = priceSummaryById.get(d.id)?.startingPaise ?? d.base_price_paise;
      for (const b of priceBrackets) {
        if (p >= b.minPaise && p <= b.maxPaise) {
          counts.set(b.id, (counts.get(b.id) ?? 0) + 1);
        }
      }
    }
    return {
      allCount: base.length,
      items: priceBrackets.map((b) => ({ ...b, count: counts.get(b.id) ?? 0 })),
    };
  }, [searchMatched, matchesFacets, priceBrackets, priceSummaryById]);

  // Real locality counts & real quick locations from existing designs
  const localityFacet = useMemo(() => {
    const base = searchMatched.filter((d) => matchesFacets(d, { locality: true }));
    const allNames = new Set<string>();
    for (const l of localities) allNames.add(l.name);
    for (const d of designs) {
      for (const l of d.localities ?? []) allNames.add(l);
    }

    const counts: Record<string, number> = {};
    for (const name of allNames) {
      let c = 0;
      for (const d of base) {
        if (!d.artist_name || !d.localities?.length || d.localities.some((l) => l.toLowerCase() === name.toLowerCase())) {
          c++;
        }
      }
      counts[name] = c;
    }

    // Real served localities from designs (not hardcoded!)
    const servedNames = Array.from(
      new Set(designs.flatMap((d) => d.localities ?? [])),
    ).sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0) || a.localeCompare(b));

    const quick = ["All Hyderabad", "Near me (GPS)"];
    if (userLocality && !quick.includes(userLocality)) quick.push(userLocality);
    for (const name of servedNames) {
      if (quick.length >= 5) break;
      if (!quick.includes(name)) quick.push(name);
    }

    return { allCount: base.length, counts, quick };
  }, [searchMatched, matchesFacets, localities, designs, userLocality]);

  // Real artists present in designs
  const artistFacet = useMemo(() => {
    const base = searchMatched.filter((d) => matchesFacets(d, { artist: true }));
    const allArtistsMap = new Map<string, string>();
    for (const d of designs) {
      if (d.artist_slug && d.artist_name) allArtistsMap.set(d.artist_slug, d.artist_name);
    }
    const counts = new Map<string, number>();
    for (const d of base) {
      if (d.artist_slug) counts.set(d.artist_slug, (counts.get(d.artist_slug) ?? 0) + 1);
    }
    const items = Array.from(allArtistsMap.entries())
      .map(([slug, name]) => ({ slug, name, count: counts.get(slug) ?? 0 }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const activeArtistName =
      artistSlug === "all" ? null : (allArtistsMap.get(artistSlug) ?? artistSlug);
    return { allCount: base.length, items, activeArtistName };
  }, [designs, searchMatched, matchesFacets, artistSlug]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (category !== "all") count++;
    if (artistSlug !== "all") count++;
    if (activeBracket) count++;
    if (activeLocality) count++;
    if (onlyServed) count++;
    if (effectiveSort !== "featured") count++;
    return count;
  }, [category, artistSlug, activeBracket, activeLocality, onlyServed, effectiveSort]);

  const hasActiveFilters = activeFilterCount > 0 || q.trim() !== "";

  function clearAllFilters() {
    setQ("");
    const sp = new URLSearchParams(params);
    sp.delete("category");
    sp.delete("artist");
    if (sp.toString() !== params.toString()) {
      router.replace(`/designs${sp.size ? `?${sp}` : ""}`, { scroll: false });
    }
    setPriceBracketId("all");
    setUserLocality("All Hyderabad");
    setUserCoord(null);
    setOnlyServed(false);
    setSort("featured");
  }

  return (
    <>
      {/* 1. Search Bar + Filter Trigger Button (Single Row) */}
      <div className="mt-4 flex items-center gap-2 sm:gap-3">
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
            placeholder="Search design, category, artist, area…"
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

      {/* 2. Quick Filter Tags / Chips Row (Real data + real counts) */}
      <div
        className="scroller scroller-bleed mt-2.5 pb-1 flex items-center gap-1.5"
        role="radiogroup"
        aria-label="Quick filters"
      >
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
          <span>
            {userLocality}
            {userLocality === "All Hyderabad"
              ? ` (${localityFacet.allCount})`
              : userLocality !== "Near me (GPS)" && localityFacet.counts[userLocality] != null
                ? ` (${localityFacet.counts[userLocality]})`
                : ""}
          </span>
          <span className="text-[10px] opacity-70">▾</span>
        </button>

        {artistFacet.activeArtistName && (
          <button
            type="button"
            onClick={() => setArtist("all")}
            className="chip flex items-center gap-1.5 text-xs whitespace-nowrap !bg-plum !text-ivory font-semibold"
          >
            <span>By {artistFacet.activeArtistName}</span>
            <span aria-hidden>×</span>
          </button>
        )}

        <button
          type="button"
          role="radio"
          aria-checked={category === "all"}
          className={`chip text-xs whitespace-nowrap ${category === "all" ? "!bg-plum !text-ivory font-semibold" : ""}`}
          onClick={() => setCategory("all")}
        >
          All ({usedCategories.allCount})
        </button>
        {usedCategories.items.map((c) => (
          <button
            key={c.slug}
            type="button"
            role="radio"
            aria-checked={category === c.slug}
            className={`chip text-xs whitespace-nowrap ${category === c.slug ? "!bg-plum !text-ivory font-semibold" : ""}`}
            onClick={() => setCategory(c.slug)}
          >
            {c.name} ({c.count})
          </button>
        ))}

        {priceFacet.items.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPriceBracketId(priceBracketId === p.id ? "all" : p.id)}
            className={`chip text-xs whitespace-nowrap ${priceBracketId === p.id ? "!bg-plum !text-ivory font-semibold" : ""}`}
          >
            {p.label} ({p.count})
          </button>
        ))}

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
          <span className="font-semibold text-plum-ink">{list.length}</span> {list.length === 1 ? "design" : "designs"} available
          {activeLocality &&
            (userLocality === "Near me (GPS)"
              ? " near your location"
              : onlyServed
                ? ` in ${userLocality}`
                : ` near ${userLocality}`)}
        </p>
        {sortOptions.length > 1 && (
          <div className="flex items-center gap-1.5 flex-none whitespace-nowrap">
            <label htmlFor="sort-select" className="text-muted flex-none whitespace-nowrap">
              Sort:
            </label>
            <CustomSelect
              id="sort-select"
              size="sm"
              align="right"
              menuMinWidth={190}
              value={effectiveSort}
              onChange={(v) => setSort(v as Sort)}
              options={sortOptions.map((o) => ({ value: o.val, label: o.label }))}
            />
          </div>
        )}
      </div>

      {/* 4. Filter Bottom Sheet Modal */}
      <BottomSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Filter Designs"
        activeCount={activeFilterCount}
        onReset={clearAllFilters}
        applyLabel={`Show ${list.length} ${list.length === 1 ? "design" : "designs"}`}
      >
        {/* Section A: Delivery Location & Proximity */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-plum">1. Delivering to</h3>
            <button
              type="button"
              onClick={() => setLocationModalOpen(true)}
              className="text-xs font-semibold text-rose-deep hover:underline"
            >
              Search all areas →
            </button>
          </div>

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
              <span className="truncate">
                {userLocality === "All Hyderabad" ? "Search your area or locality in Hyderabad..." : userLocality}
              </span>
            </div>
            <span className="text-[11px] font-semibold text-rose-deep flex-none ml-2">Change</span>
          </button>

          <div className="flex flex-wrap items-center gap-1.5 py-0.5">
            {localityFacet.quick.map((loc) => {
              const isSelected = userLocality === loc;
              const count =
                loc === "All Hyderabad"
                  ? localityFacet.allCount
                  : loc === "Near me (GPS)"
                    ? null
                    : (localityFacet.counts[loc] ?? null);
              return (
                <button
                  key={loc}
                  type="button"
                  onClick={() => {
                    if (loc === "Near me (GPS)") {
                      detectLocation();
                    } else {
                      setUserLocality(loc);
                      setUserCoord(
                        loc === "All Hyderabad" ? null : resolveLocalityCoord(loc, localities),
                      );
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
                  <span>
                    {loc === "Near me (GPS)" && locating ? "Locating..." : loc}
                    {count !== null ? ` (${count})` : ""}
                  </span>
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
              <span>
                {userLocality === "Near me (GPS)"
                  ? "Show artists serving my GPS area only"
                  : `Show artists who travel directly to ${userLocality} only`}
              </span>
            </label>
          )}
        </div>

        {/* Section B: Design Category */}
        <div className="border-t hairline pt-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-plum">2. Design Category</h3>
          <div className="flex flex-wrap items-center gap-1.5 py-0.5">
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={`chip chip-sm flex-none whitespace-nowrap ${
                category === "all" ? "!bg-plum !text-ivory font-semibold shadow-xs" : ""
              }`}
            >
              All Categories ({usedCategories.allCount})
            </button>
            {usedCategories.items.map((c) => {
              const isSelected = category === c.slug;
              return (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => setCategory(c.slug)}
                  className={`chip chip-sm flex-none whitespace-nowrap ${
                    isSelected ? "!bg-plum !text-ivory font-semibold shadow-xs" : ""
                  }`}
                >
                  {c.name} ({c.count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Section C: Price Range (Real Calculated Prices) */}
        <div className="border-t hairline pt-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-plum">3. Price Range</h3>
          <div className="flex flex-wrap items-center gap-1.5 py-0.5">
            <button
              type="button"
              onClick={() => setPriceBracketId("all")}
              className={`chip chip-sm flex-none whitespace-nowrap ${
                !activeBracket ? "!bg-plum !text-ivory font-semibold shadow-xs" : ""
              }`}
            >
              All prices ({priceFacet.allCount})
            </button>
            {priceFacet.items.map((p) => {
              const isSelected = priceBracketId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={p.count === 0 && !isSelected}
                  onClick={() => setPriceBracketId(p.id)}
                  className={`chip chip-sm flex-none whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                    isSelected ? "!bg-plum !text-ivory font-semibold shadow-xs" : ""
                  }`}
                >
                  {p.label} ({p.count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Artist Section when multiple artists or artist param active */}
        {(artistFacet.items.length > 1 || artistSlug !== "all") && (
          <div className="border-t hairline pt-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-plum">Artist</h3>
            <div className="flex flex-wrap items-center gap-1.5 py-0.5">
              <button
                type="button"
                onClick={() => setArtist("all")}
                className={`chip chip-sm flex-none whitespace-nowrap ${
                  artistSlug === "all" ? "!bg-plum !text-ivory font-semibold shadow-xs" : ""
                }`}
              >
                All Artists ({artistFacet.allCount})
              </button>
              {artistFacet.items.map((a) => (
                <button
                  key={a.slug}
                  type="button"
                  onClick={() => setArtist(a.slug)}
                  className={`chip chip-sm flex-none whitespace-nowrap ${
                    artistSlug === a.slug ? "!bg-plum !text-ivory font-semibold shadow-xs" : ""
                  }`}
                >
                  {a.name} ({a.count})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Section D: Sort Order (Only shown when multiple sort orders apply) */}
        {sortOptions.length > 1 && (
          <div className="border-t hairline pt-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-plum">
              {artistFacet.items.length > 1 || artistSlug !== "all" ? "5. Sort By" : "4. Sort By"}
            </h3>
            <div className="flex flex-wrap items-center gap-1.5 py-0.5">
              {sortOptions.map((s) => (
                <button
                  key={s.val}
                  type="button"
                  onClick={() => setSort(s.val)}
                  className={`chip chip-sm flex-none whitespace-nowrap ${
                    effectiveSort === s.val ? "!bg-plum !text-ivory font-semibold shadow-xs" : ""
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}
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
            setUserCoord(resolveLocalityCoord(loc, localities));
          }
        }}
        currentLocality={userLocality}
        localities={localities}
        localityCounts={localityFacet.counts}
        itemNoun="design"
      />

      {/* 5. Designs Grid */}
      {list.length ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 stagger-feed">
          {list.map((d) => (
            <DesignCard
              key={d.slug}
              design={d}
              startingPricePaise={getStartingPrice(d)}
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
              ? `No designs directly serve ${userLocality}. Try unchecking 'Show artists who travel directly' to see nearby artists.`
              : "Try adjusting your search query, price range or category."}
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
