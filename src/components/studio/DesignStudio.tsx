"use client";

import Link from "next/link";
import { useState, useMemo, useRef } from "react";
import { formatPaise } from "@/lib/money";
import { formatDuration } from "@/lib/time";
import { HandIllustration } from "@/components/hand/HandIllustration";
import { HeroMediaCarousel } from "@/components/home/HeroMediaCarousel";
import type { HeroSlide } from "@/server/hero-slides";
import { COMPLEXITY_LABEL, previewArt, previewSide, StudioCategory, StudioDesign } from "./types";

interface Props {
  designs: StudioDesign[];
  categories: StudioCategory[];
  heroSlides: HeroSlide[];
  initialSlug?: string;
}

export function DesignStudio({ designs, categories, heroSlides, initialSlug }: Props) {
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [selectedSlug, setSelectedSlug] = useState<string>(
    initialSlug ?? designs.find((d) => d.featured)?.slug ?? designs[0]?.slug ?? "",
  );
  const detailsRef = useRef<HTMLDivElement>(null);

  // Dynamic categories from database, preserving "All" first
  const filterCategories = useMemo(() => {
    const list = [{ slug: "all", name: "All" }];
    if (categories && categories.length > 0) {
      categories.forEach((c) => {
        if (c.slug !== "all") {
          list.push({ slug: c.slug, name: c.name });
        }
      });
    } else {
      const seen = new Set<string>();
      designs.forEach((d) => {
        if (d.category_slug && !seen.has(d.category_slug)) {
          seen.add(d.category_slug);
          list.push({ slug: d.category_slug, name: d.category_name || d.category_slug });
        }
      });
    }
    return list;
  }, [categories, designs]);

  // Filter logic: handles category_slug and region ('feet')
  const visibleDesigns = useMemo(() => {
    if (activeFilter === "all") return designs;
    if (activeFilter === "feet") return designs.filter((d) => d.region === "feet" || d.category_slug === "feet");
    return designs.filter((d) => d.category_slug === activeFilter);
  }, [designs, activeFilter]);

  const selected = useMemo(() => {
    return visibleDesigns.find((d) => d.slug === selectedSlug) ?? visibleDesigns[0] ?? designs[0];
  }, [visibleDesigns, selectedSlug, designs]);

  const handleSelectDesign = (slug: string) => {
    setSelectedSlug(slug);
  };

  return (
    <div className="w-full">
      {/* 1. Hero Section */}
      <section className="container-v pt-6 sm:pt-10 pb-8 text-center max-w-4xl mx-auto">
        <p className="eyebrow text-[1.05rem] sm:text-[1.15rem]">Mehndi artists in Hyderabad</p>
        <h1 className="mt-2 text-[clamp(2.1rem,6.5vw,3.75rem)] font-display text-plum leading-tight">
          Your mehndi. Your design. Your style.
        </h1>
        <p className="mt-2 text-sm sm:text-base text-muted max-w-xl mx-auto">
          Discover handcrafted mehndi designs, watch artistry in motion, and book verified Hyderabad artists for your celebration.
        </p>

        {/* 2. Hero Media Carousel (Auto-scrolling videos & images controlled from Admin) */}
        <div className="mt-6 sm:mt-8">
          <HeroMediaCarousel slides={heroSlides} />
        </div>

        {/* 3. Call to Action Buttons (Directly below the video carousel) */}
        <div className="mt-6 sm:mt-8 flex flex-wrap items-center justify-center gap-3">
          <a href="#choose-design" className="btn btn-primary px-7 py-3 text-base shadow-sm">
            Explore designs
          </a>
          <Link href="/designs" className="btn btn-secondary px-7 py-3 text-base">
            Book an artist
          </Link>
        </div>
      </section>

      {/* 4. Choose a Design Section with Expanded Filters */}
      <section id="choose-design" className="container-v py-10 sm:py-14 border-t hairline scroll-mt-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-3xl sm:text-4xl font-display text-plum">Choose a design</h2>
            <p className="text-sm text-muted mt-1">
              Select your style to preview pricing, duration, and book instantly.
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
                {f.name}
              </button>
            );
          })}
        </div>

        {/* Designs Scroller / Grid */}
        <div className="scroller scroller-bleed mt-2 pt-3 pb-4 gap-4" role="radiogroup" aria-label="Mehndi designs list">
          {visibleDesigns.map((d) => {
            const isSelected = d.slug === selected?.slug;
            const coverPhoto = d.photos?.[0];
            const art = previewArt(d);

            return (
              <button
                key={d.slug}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => handleSelectDesign(d.slug)}
                className={`w-[clamp(140px,40vw,175px)] flex-none rounded-[var(--radius-md)] p-2.5 text-left transition-all ${
                  isSelected
                    ? "border-2 border-plum bg-white shadow-md ring-1 ring-plum/20"
                    : "border hairline bg-white/80 hover:bg-white hover:border-rose shadow-xs"
                }`}
              >
                <div className="relative aspect-square w-full rounded-[6px] overflow-hidden bg-blush/50">
                  {coverPhoto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={coverPhoto} alt={d.name} className="h-full w-full object-cover" />
                  ) : (
                    <HandIllustration side={previewSide(d)} art={art} />
                  )}
                  {d.region === "feet" && (
                    <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 py-0.5 text-[0.65rem] text-white">
                      Feet
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs font-semibold text-rose-deep truncate">{d.category_name}</p>
                <p className="text-sm font-semibold text-plum-ink leading-snug line-clamp-1">{d.name}</p>
                <div className="mt-1 flex items-baseline justify-between text-xs">
                  <span className="font-semibold text-plum">{formatPaise(d.base_price_paise)}</span>
                  <span className="text-muted">{formatDuration(d.duration_minutes)}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Design Quick Details Panel */}
        {selected && (
          <div
            ref={detailsRef}
            className="mt-6 rounded-[var(--radius-lg)] border hairline bg-white p-5 sm:p-7 shadow-sm transition-all"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-rose-deep">
                    {selected.category_name}
                  </span>
                  {selected.complexity && (
                    <>
                      <span className="text-muted">•</span>
                      <span className="text-xs text-muted font-medium">
                        {COMPLEXITY_LABEL[selected.complexity] || selected.complexity}
                      </span>
                    </>
                  )}
                  {selected.artist_name && (
                    <>
                      <span className="text-muted">•</span>
                      <span className="text-xs text-plum font-semibold">
                        by {selected.artist_name}
                      </span>
                    </>
                  )}
                </div>

                <h3 className="text-2xl sm:text-3xl font-display text-plum">{selected.name}</h3>
                <p className="text-sm text-muted max-w-2xl line-clamp-2">{selected.description}</p>

                <div className="pt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                  <div>
                    <span className="text-xs text-muted block">Starting price</span>
                    <span className="text-xl font-bold text-plum">{formatPaise(selected.base_price_paise)}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted block">Estimated session</span>
                    <span className="text-xl font-bold text-plum">{formatDuration(selected.duration_minutes)}</span>
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 flex-none min-w-[200px]">
                {selected.status === "unavailable" || selected.artist_is_published === false ? (
                  <span className="rounded-[var(--radius-sm)] border border-amber-300 bg-amber-50 p-2 text-center text-xs font-semibold text-amber-900">
                    Not currently taking bookings
                  </span>
                ) : (
                  <Link
                    href={`/book/${selected.slug}`}
                    className="btn btn-primary text-center justify-center py-3 text-sm shadow-sm"
                  >
                    Book this design
                  </Link>
                )}
                <Link
                  href={`/designs/${selected.slug}`}
                  className="btn btn-secondary text-center justify-center py-2.5 text-sm"
                >
                  View full design details
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
