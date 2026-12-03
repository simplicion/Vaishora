"use client";

import { useMemo, useState } from "react";
import { ActionForm } from "@/components/admin/ActionForm";
import { DesignPhotoManager } from "./DesignPhotoManager";
import { DesignMediaFields } from "./DesignMediaFields";
import type { ArtistDesign } from "@/server/artist-portal";
import type { ActionState } from "@/app/admin/actions";
import { formatPaise } from "@/lib/money";
import {
  computeDesignStartingPrice,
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

export function DesignForm({
  action,
  categories,
  rates,
  bundles,
  marginBp = 1500,
  advancePercent = 30,
  design,
}: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  categories: { slug: string; name: string; description?: string }[];
  rates: CategoryPlacementRate[];
  bundles: CategoryBundleRule[];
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
  const catBundles = useMemo(
    () => bundles.filter((b) => b.active && b.category_slug === categorySlug),
    [bundles, categorySlug],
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
  const startingPricePaise = useMemo(
    () => computeDesignStartingPrice(categorySlug, validSelected, rates, d?.base_price_paise ?? 10_000),
    [categorySlug, validSelected, rates, d?.base_price_paise],
  );

  const commissionPct = Math.round(marginBp) / 100;
  const walletNetPct = Math.max(0, advancePercent - commissionPct);
  const offlinePct = Math.max(0, 100 - advancePercent);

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

        <fieldset>
          <legend className="text-sm font-semibold text-plum-ink">Design type</legend>
          <p className="mt-0.5 text-xs text-muted">Choose the style category — pricing tiers are standardized automatically.</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => {
              const checked = categorySlug === c.slug;
              return (
                <label
                  key={c.slug}
                  className={`cursor-pointer rounded-[var(--radius-sm)] border p-3 transition-colors ${
                    checked ? "border-plum bg-blush/50 ring-2 ring-rose/40" : "hairline bg-white hover:border-rose/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="category_slug"
                    value={c.slug}
                    checked={checked}
                    onChange={() => onCategoryChange(c.slug)}
                    className="sr-only"
                  />
                  <span className="block text-sm font-semibold text-plum-ink">{c.name}</span>
                  {c.description ? <span className="mt-0.5 block text-xs text-muted line-clamp-2">{c.description}</span> : null}
                </label>
              );
            })}
          </div>
        </fieldset>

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
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-sm)] border p-3 transition-colors ${
                      isChecked ? "border-plum bg-blush/40 ring-1 ring-plum/30" : "hairline bg-white hover:border-rose/60"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        name="supported_placements"
                        value={r.placement_code}
                        checked={isChecked}
                        onChange={() => togglePlacement(r.placement_code)}
                        className="h-4 w-4 flex-none accent-plum"
                      />
                      <span className="text-sm font-medium text-plum-ink">{r.label ?? r.placement_code}</span>
                    </span>
                    <span className="flex-none text-xs font-semibold text-plum">
                      {formatPaise(r.price_paise)}
                      {r.unit_mode === "per_side" ? "/side" : ""}
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="mt-2 text-xs text-danger">No placement prices are enabled yet for this category in Admin.</p>
          )}

          {catBundles.length > 0 && (
            <div className="mt-2 rounded-[var(--radius-sm)] border border-plum/20 bg-ivory p-2.5 text-xs text-plum-ink">
              {catBundles.map((b) => (
                <p key={b.id}>
                  <span className="font-semibold">{b.label}:</span> {formatPaise(b.bundle_price_paise)} combined when customers choose both.
                </p>
              ))}
            </div>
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

      <section className="card space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl">Platform pricing</h2>
          <span className="rounded-full bg-blush px-3 py-1 text-xs font-semibold text-plum">
            Listed from {formatPaise(startingPricePaise)}
          </span>
        </div>

        <div className="rounded-[var(--radius-md)] border hairline bg-ivory/70 p-3.5 text-xs text-plum-ink space-y-1">
          <p className="font-semibold text-plum">Prices are automatically set by VAISHORA per applying area</p>
          <p className="text-muted">
            Customers see exact per-side / package rates when booking. You keep{" "}
            <span className="font-semibold text-plum-ink">{(100 - commissionPct).toFixed(0)}%</span> ({commissionPct.toFixed(0)}% platform commission): customer pays{" "}
            {advancePercent}% online ({walletNetPct.toFixed(0)}% credited to your payout wallet + {commissionPct.toFixed(0)}% fee) and {offlinePct}% directly offline at the booking.
          </p>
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
