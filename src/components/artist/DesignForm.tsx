"use client";

import { useMemo, useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { CustomSelect } from "@/components/ui/CustomSelect";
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
  const selected = categories.find((c) => c.slug === value) ?? categories[0];

  return (
    <div className="space-y-1">
      <CustomSelect
        id="design-category-trigger"
        name="category_slug"
        ariaLabelledBy="design-category-label"
        value={selected?.slug ?? value}
        onChange={onChange}
        placeholder="Select a design"
        options={categories.map((c) => ({
          value: c.slug,
          label: c.name,
          description: c.description,
        }))}
      />
      {selected?.description && (
        <p className="text-xs text-muted">{selected.description}</p>
      )}
    </div>
  );
}

export function DesignForm({
  action,
  categories,
  rates,
  design,
  show3DPreview,
}: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  categories: CategoryOption[];
  rates: CategoryPlacementRate[];
  bundles?: CategoryBundleRule[];
  marginBp?: number;
  advancePercent?: number;
  design?: ArtistDesign;
  show3DPreview?: boolean;
}) {
  const d = design;
  const initialCategory = d?.category_slug ?? categories[0]?.slug ?? "";
  const [categorySlug, setCategorySlug] = useState(initialCategory);
  const [pricingMode, setPricingMode] = useState<"platform" | "custom">(
    d?.pricing_mode === "custom" ? "custom" : "platform",
  );
  const [customPriceRupees, setCustomPriceRupees] = useState(() =>
    d?.pricing_mode === "custom" ? String(Math.round((d.base_price_paise ?? 0) / 100)) : "",
  );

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
        show3DPreview={show3DPreview}
        photos={
          <DesignPhotoManager
            initialPhotos={d?.photos.map((p) => ({ id: p.id, url: p.url })) ?? []}
            max={10}
            label=""
            hint=""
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

        <div className="space-y-2">
          <span className="block text-sm font-semibold text-plum-ink">Pricing mode</span>
          <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Pricing mode">
            <button
              type="button"
              role="radio"
              aria-checked={pricingMode === "platform"}
              onClick={() => setPricingMode("platform")}
              className={`rounded-[var(--radius-sm)] border p-3 text-left transition-colors ${
                pricingMode === "platform"
                  ? "border-plum bg-blush/50 ring-1 ring-plum/30"
                  : "hairline bg-white hover:border-rose/60"
              }`}
            >
              <p className="text-sm font-semibold text-plum-ink">Platform pricing</p>
              <p className="mt-0.5 text-xs text-muted">
                VAISHORA calculates price by area, sides, and guests automatically.
              </p>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={pricingMode === "custom"}
              onClick={() => setPricingMode("custom")}
              className={`rounded-[var(--radius-sm)] border p-3 text-left transition-colors ${
                pricingMode === "custom"
                  ? "border-plum bg-blush/50 ring-1 ring-plum/30"
                  : "hairline bg-white hover:border-rose/60"
              }`}
            >
              <p className="text-sm font-semibold text-plum-ink">Custom pricing</p>
              <p className="mt-0.5 text-xs text-muted">
                Set your own fixed package price. No platform pricing calculation is applied.
              </p>
            </button>
          </div>
          <input type="hidden" name="pricing_mode" value={pricingMode} />
        </div>

        {pricingMode === "custom" && (
          <div className="field rounded-[var(--radius-sm)] border border-plum/20 bg-blush/35 p-3.5">
            <label htmlFor="custom_price_rupees">Your fixed price (₹)</label>
            <input
              id="custom_price_rupees"
              name="custom_price_rupees"
              type="number"
              inputMode="numeric"
              min={50}
              max={500000}
              required
              value={customPriceRupees}
              onChange={(e) => setCustomPriceRupees(e.target.value)}
              placeholder="e.g. 1500"
              className="input bg-white"
            />
            <p className="field-hint">
              Customers will pay this exact fixed amount. Clearly mention in the description below what areas, sides, and guests are included.
            </p>
          </div>
        )}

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
            placeholder={
              pricingMode === "custom"
                ? "Describe everything included in your custom price (e.g. both hands front & back, feet, guests, organic cones)…"
                : "Motifs, style, how dark the stain gets, what makes this work special…"
            }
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
