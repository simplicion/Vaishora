"use client";

import Link from "next/link";
import { useState, useMemo } from "react";
import { formatPaise } from "@/lib/money";
import {
  computeDesignPriceSummary,
  DEFAULT_PRICING_SETTINGS,
  type CategoryBundleRule,
  type CategoryPlacementRate,
  type PricingRule,
  type PricingSettings,
} from "@/lib/pricing";
import { HandIllustration } from "@/components/hand/HandIllustration";
import { HeroMediaCarousel } from "@/components/home/HeroMediaCarousel";
import type { HeroSlide } from "@/server/hero-slides";
import { previewArt, previewSide, StudioCategory, StudioDesign } from "./types";

interface Props {
  designs: StudioDesign[];
  categories: StudioCategory[];
  heroSlides: HeroSlide[];
  placementRates?: CategoryPlacementRate[];
  bundleRules?: CategoryBundleRule[];
  pricingRules?: PricingRule[];
  pricingSettings?: PricingSettings;
  initialSlug?: string;
}

export function DesignStudio({
  designs,
  categories,
  heroSlides,
  placementRates = [],
  bundleRules = [],
  pricingRules = [],
  pricingSettings = DEFAULT_PRICING_SETTINGS,
}: Props) {
  const [activeFilter, setActiveFilter] = useState<string>("all");

  const startingPriceById = useMemo(() => {
    const map = new Map<string, number>();
    const ctx = { rates: placementRates, bundles: bundleRules };
    for (const d of designs) {
      const summary = computeDesignPriceSummary(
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
      );
      map.set(d.id, summary.startingPaise);
    }
    return map;
  }, [designs, placementRates, bundleRules, pricingRules, pricingSettings]);

  // Only show categories that actually have designs, with real counts
  const filterCategories = useMemo(() => {
    const counts = new Map<string, number>();
    const fallbackNames = new Map<string, string>();
    for (const d of designs) {
      if (!d.category_slug) continue;
      counts.set(d.category_slug, (counts.get(d.category_slug) ?? 0) + 1);
      if (!fallbackNames.has(d.category_slug)) {
        fallbackNames.set(d.category_slug, d.category_name || d.category_slug);
      }
    }
    const list: Array<{ slug: string; name: string; count: number }> = [
      { slug: "all", name: "All", count: designs.length },
    ];
    if (categories && categories.length > 0) {
      for (const c of categories) {
        if (c.slug === "all") continue;
        const count = counts.get(c.slug) ?? 0;
        if (count > 0) list.push({ slug: c.slug, name: c.name, count });
      }
    } else {
      for (const [slug, count] of counts.entries()) {
        list.push({ slug, name: fallbackNames.get(slug) ?? slug, count });
      }
    }
    return list;
  }, [categories, designs]);

  // Filter logic: handles category_slug and region ('feet')
  const visibleDesigns = useMemo(() => {
    if (activeFilter === "all") return designs;
    if (activeFilter === "feet") return designs.filter((d) => d.region === "feet" || d.category_slug === "feet");
    return designs.filter((d) => d.category_slug === activeFilter);
  }, [designs, activeFilter]);

  return (
    <div className="w-full">
      {/* 1. Hero Section */}
      <section className="container-v pt-6 sm:pt-10 pb-8 text-center max-w-4xl mx-auto">
        {/* The eyebrow is part of the H1 (same look) so the page's main heading carries the primary
            search phrase "mehendi artists in Hyderabad", not only the brand line. */}
        <h1>
          <span className="eyebrow block text-[1.05rem] font-normal tracking-normal leading-normal sm:text-[1.15rem]">Mehendi artists in Hyderabad</span>
          <span className="mt-2 block text-[clamp(2.1rem,6.5vw,3.75rem)] font-display text-plum leading-tight">Your mehendi. Your design. Your style.</span>
        </h1>
        <p className="mt-2 text-sm sm:text-base text-muted max-w-xl mx-auto">
          Discover handcrafted mehendi designs, watch artistry in motion, and book verified Hyderabad artists for your celebration.
        </p>

        {/* 2. Hero Media Carousel (Auto-scrolling videos & images controlled from Admin) */}
        <div className="mt-6 sm:mt-8">
          <HeroMediaCarousel slides={heroSlides} />
        </div>

        {/* 3. Call to Action Buttons (Directly below the video carousel) */}
        <div className="mt-6 sm:mt-8 mx-auto grid max-w-md grid-cols-2 gap-2.5 sm:flex sm:max-w-none sm:items-center sm:justify-center sm:gap-3">
          <a href="#choose-design" className="btn btn-primary px-3 py-2.5 text-sm whitespace-nowrap shadow-sm sm:px-7 sm:py-3 sm:text-base">
            Explore designs
          </a>
          <Link href="/designs" className="btn btn-secondary px-3 py-2.5 text-sm whitespace-nowrap sm:px-7 sm:py-3 sm:text-base">
            Book an artist
          </Link>
        </div>
      </section>

      {/* 4. Choose a Design Section with Expanded Filters */}
      <section id="choose-design" className="container-v pt-10 pb-4 sm:pt-14 sm:pb-6 border-t hairline scroll-mt-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-3xl sm:text-4xl font-display text-plum">Choose a design</h2>
            <p className="text-sm text-muted mt-1">
              Select your style to explore details and book instantly.
            </p>
          </div>
          <Link href="/designs" className="link tap-link text-sm whitespace-nowrap self-start sm:self-auto inline-flex items-center gap-1">
            <span>Browse all designs</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <line x1="7" y1="17" x2="17" y2="7" />
              <polyline points="7 7 17 7 17 17" />
            </svg>
          </Link>
        </div>

        {/* Filter chips (horizontal scroller on mobile) */}
        <div className="scroller scroller-bleed mt-4 pt-1 pb-2" role="radiogroup" aria-label="Design category filters">
          {filterCategories.map((f) => {
            const isActive = activeFilter === f.slug;
            return (
              <button
                key={f.slug}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => {
                  setActiveFilter(f.slug);
                }}
                className={`chip transition-all ${
                  isActive
                    ? "!bg-plum !text-ivory font-semibold shadow-sm"
                    : "hover:bg-blush/40"
                }`}
              >
                {f.name} ({f.count})
              </button>
            );
          })}
        </div>

        {/* Designs Grid (2 cols on mobile, 4 cards per row on desktop) */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4" aria-label="Mehendi designs list">
          {visibleDesigns.map((d) => {
            const art = previewArt(d);
            const coverPhoto = d.photos?.[0] ?? (!art ? (d.assets?.palm_photo ?? d.assets?.back_photo) : undefined);

            return (
              <Link
                key={d.slug}
                href={`/designs/${d.slug}`}
                className="group min-w-0 rounded-[var(--radius-md)] border hairline bg-white/80 p-2.5 sm:p-3 text-left shadow-xs transition-all hover:border-rose hover:bg-white hover:shadow-sm"
              >
                <div className="relative aspect-square w-full rounded-[6px] overflow-hidden bg-blush/50">
                  {coverPhoto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={coverPhoto} alt={d.name} className="h-full w-full object-cover transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:scale-[1.03]" />
                  ) : (
                    <HandIllustration side={previewSide(d)} art={art} />
                  )}
                  {d.region === "feet" && (
                    <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 py-0.5 text-[0.65rem] text-white">
                      Feet
                    </span>
                  )}
                </div>
                <p className="mt-2.5 text-xs font-semibold text-rose-deep truncate">{d.category_name}</p>
                <p className="text-sm sm:text-base font-semibold text-plum-ink leading-snug line-clamp-1">{d.name}</p>
                <div className="mt-1 flex items-baseline justify-between text-xs sm:text-sm">
                  <span className="font-semibold text-plum">
                    From {formatPaise(startingPriceById.get(d.id) ?? d.base_price_paise)}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
