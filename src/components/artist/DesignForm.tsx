"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { DesignPhotoManager } from "./DesignPhotoManager";
import { DesignMediaFields } from "./DesignMediaFields";
import type { ArtistDesign } from "@/server/artist-portal";
import type { ActionState } from "@/app/admin/actions";
import {
  deriveLegacyRegion,
  type CategoryBundleRule,
  type CategoryPlacementRate,
  type PlacementCode,
} from "@/lib/pricing";

function defaultForCategory(catRates: CategoryPlacementRate[]): PlacementCode[] {
  if (!catRates.length) return ["front_palm"];
  if (catRates.some((r) => r.placement_code === "bridal_full_arm")) {
    return catRates.slice(0, 2).map((r) => r.placement_code);
  }
  return [catRates[0].placement_code];
}

interface CategoryOption {
  slug: string;
  name: string;
  description?: string;
}

function CustomDesignCategorySelect({
  categories,
  value,
  onChange,
}: {
  categories: CategoryOption[];
  value: string;
  onChange: (slug: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(
      0,
      categories.findIndex((c) => c.slug === value),
    ),
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selected = categories.find((c) => c.slug === value) ?? categories[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function selectSlug(slug: string) {
    onChange(slug);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (!categories.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        const idx = Math.max(
          0,
          categories.findIndex((c) => c.slug === value),
        );
        setActiveIndex(idx);
        setOpen(true);
        return;
      }
      setActiveIndex((prev) =>
        e.key === "ArrowDown"
          ? (prev + 1) % categories.length
          : (prev - 1 + categories.length) % categories.length,
      );
    } else if (open && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      const target = categories[activeIndex];
      if (target) selectSlug(target.slug);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <input type="hidden" name="category_slug" value={selected?.slug ?? value} />
      <button
        ref={triggerRef}
        id="design-category-trigger"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby="design-category-label"
        onClick={() => {
          const idx = Math.max(
            0,
            categories.findIndex((c) => c.slug === value),
          );
          setActiveIndex(idx);
          setOpen((v) => !v);
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-[var(--radius-sm)] border bg-white px-3.5 py-2.5 text-left transition-colors ${
          open ? "border-plum ring-2 ring-rose/40" : "hairline hover:border-rose/60"
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-plum-ink">
            {selected?.name ?? "Select a design"}
          </span>
          {selected?.description && (
            <span className="mt-0.5 block truncate text-xs text-muted">{selected.description}</span>
          )}
        </span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`flex-none text-plum transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-labelledby="design-category-label"
          className="absolute left-0 right-0 z-30 mt-1.5 max-h-72 overflow-y-auto rounded-[var(--radius-md)] border border-plum/20 bg-white p-1.5 shadow-lg"
        >
          {categories.map((c, idx) => {
            const isSelected = c.slug === selected?.slug;
            const isActive = idx === activeIndex;
            return (
              <li key={c.slug} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectSlug(c.slug)}
                  className={`flex w-full items-center justify-between gap-3 rounded-[var(--radius-sm)] px-3 py-2.5 text-left transition-colors ${
                    isSelected
                      ? "bg-blush/70 text-plum"
                      : isActive
                        ? "bg-blush/35 text-plum-ink"
                        : "text-plum-ink hover:bg-blush/30"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{c.name}</span>
                    {c.description && (
                      <span className="mt-0.5 block text-xs text-muted line-clamp-2">{c.description}</span>
                    )}
                  </span>
                  {isSelected && (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="flex-none text-plum"
                      aria-hidden
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function DesignForm({
  action,
  categories,
  rates,
  design,
}: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  categories: CategoryOption[];
  rates: CategoryPlacementRate[];
  bundles?: CategoryBundleRule[];
  marginBp?: number;
  advancePercent?: number;
  design?: ArtistDesign;
}) {
  const d = design;
  const initialCategory = d?.category_slug ?? categories[0]?.slug ?? "";
  const [categorySlug, setCategorySlug] = useState(initialCategory);

  const catRates = useMemo(
    () => rates.filter((r) => r.active && r.category_slug === categorySlug),
    [rates, categorySlug],
  );

  const [selected, setSelected] = useState<PlacementCode[]>(() => {
    if (d?.supported_placements?.length) return d.supported_placements;
    const initRates = rates.filter((r) => r.active && r.category_slug === initialCategory);
    return defaultForCategory(initRates);
  });

  const validSelected = useMemo(() => {
    const allowed = new Set(catRates.map((r) => r.placement_code));
    const filtered = selected.filter((c) => allowed.has(c));
    return filtered.length ? filtered : defaultForCategory(catRates);
  }, [selected, catRates]);

  function onCategoryChange(nextSlug: string) {
    setCategorySlug(nextSlug);
    const nextRates = rates.filter((r) => r.active && r.category_slug === nextSlug);
    setSelected(defaultForCategory(nextRates));
  }

  function togglePlacement(code: PlacementCode) {
    setSelected((prev) => {
      const allowed = new Set(catRates.map((r) => r.placement_code));
      const clean = prev.filter((c) => allowed.has(c));
      return clean.includes(code) ? clean.filter((c) => c !== code) : [...clean, code];
    });
  }

  const derivedRegion = useMemo(() => deriveLegacyRegion(validSelected), [validSelected]);

  return (
    <ActionForm
      action={action}
      submitLabel={d ? "Submit changes for review" : "Submit for review"}
      pendingLabel={d ? "Saving…" : "Uploading…"}
      encType="multipart/form-data"
      resetOnSuccess={false}
      className="space-y-5"
    >
      {d && <input type="hidden" name="id" value={d.id} />}
      <input type="hidden" name="region" value={derivedRegion} />

      <DesignMediaFields
        existingAssets={d?.assets ?? {}}
        region={derivedRegion}
        videoUrl={d?.video_url}
        photos={
          <DesignPhotoManager
            initialPhotos={d?.photos.map((p) => ({ id: p.id, url: p.url })) ?? []}
            max={8}
            label={d ? "Design photos" : "Upload design photos"}
            hint="The first photo is your cover image shown on cards and search results. Drag photos or click “Make Cover” to choose the cover shot."
          />
        }
      />

      <section className="card space-y-4 p-4 sm:p-5">
        <h2 className="text-xl">Style &amp; applying areas</h2>
        <div className="field">
          <label htmlFor="name">Design name</label>
          <input
            id="name"
            name="name"
            className="input"
            required
            minLength={3}
            maxLength={80}
            defaultValue={d?.name}
            placeholder="e.g. Peacock bridal full hands"
            autoCapitalize="words"
          />
        </div>

        <div className="space-y-1.5">
          <label id="design-category-label" htmlFor="design-category-trigger" className="block text-sm font-semibold text-plum-ink">
            Select design style
          </label>
          <p className="text-xs text-muted">Choose the style category that best fits this design.</p>
          <CustomDesignCategorySelect
            categories={categories}
            value={categorySlug}
            onChange={onCategoryChange}
          />
        </div>

        <fieldset>
          <legend className="text-sm font-semibold text-plum-ink">Where can you apply this design?</legend>
          <p className="mt-0.5 text-xs text-muted">
            Select all areas you apply for this photo. Customers customize sides and hands during booking.
          </p>
          {catRates.length > 0 ? (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {catRates.map((r) => {
                const isChecked = validSelected.includes(r.placement_code);
                return (
                  <label
                    key={r.placement_code}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] border p-3 transition-colors ${
                      isChecked ? "border-plum bg-blush/40 ring-1 ring-plum/30" : "hairline bg-white hover:border-rose/60"
                    }`}
                  >
                    <input
                      type="checkbox"
                      name="supported_placements"
                      value={r.placement_code}
                      checked={isChecked}
                      onChange={() => togglePlacement(r.placement_code)}
                      className="h-4 w-4 flex-none accent-plum"
                    />
                    <span className="text-sm font-medium text-plum-ink">{r.label ?? r.placement_code}</span>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="mt-2 text-xs text-danger">No applying areas are currently enabled for this design style.</p>
          )}
        </fieldset>

        <div className="field">
          <label htmlFor="description">Description</label>
          <textarea
            id="description"
            name="description"
            className="input min-h-28"
            required
            minLength={20}
            maxLength={1500}
            defaultValue={d?.description}
            placeholder="Motifs, style, how dark the stain gets, what makes this work special…"
          />
        </div>
        <div className="field">
          <label htmlFor="includes">
            Additional notes <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="includes"
            name="includes"
            className="input"
            maxLength={300}
            defaultValue={d?.includes}
            placeholder="e.g. Organic natural henna cones included"
          />
        </div>
      </section>

      <p className="text-sm text-muted">
        {d?.review_status === "approved"
          ? "Changes are reviewed by our team before they appear in the store. Your current version stays live meanwhile."
          : "Our team reviews every design (usually within a day). You’ll get an email when it’s live."}
      </p>
    </ActionForm>
  );
}
