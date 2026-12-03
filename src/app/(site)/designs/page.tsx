import { Suspense } from "react";
import type { Metadata } from "next";
import { Catalogue } from "@/components/studio/Catalogue";
import {
  cachedBundleRules,
  cachedCategories,
  cachedDesigns,
  cachedLocalities,
  cachedPlacementRates,
  cachedPricingRules,
  cachedSettings,
} from "@/server/cached";
import type { StudioDesign } from "@/components/studio/types";

export const metadata: Metadata = {
  title: "Mehendi designs with prices — bridal, Arabic, mandala & more",
  description:
    "Browse mehendi designs by Hyderabad artists — bridal, Arabic, mandala, floral, minimal and more — with photos, 3D previews, prices and application times. Book at home.",
  alternates: { canonical: "/designs" },
  openGraph: { title: "Mehendi designs with prices", url: "/designs" },
};

async function List() {
  const [designs, categories, placementRates, bundleRules, pricingRules, settings, localities] = await Promise.all([
    cachedDesigns(),
    cachedCategories(),
    cachedPlacementRates(),
    cachedBundleRules(),
    cachedPricingRules(),
    cachedSettings(),
    cachedLocalities(),
  ]);
  const pricingSettings = {
    gst_enabled: settings.gst_enabled,
    gst_rate_bp: settings.gst_rate_bp,
    advance_percent: settings.advance_percent,
    platform_fee_paise: settings.platform_fee_paise,
  };
  return (
    <Catalogue
      designs={designs as StudioDesign[]}
      categories={categories}
      placementRates={placementRates}
      bundleRules={bundleRules}
      pricingRules={pricingRules}
      pricingSettings={pricingSettings}
      localities={localities}
    />
  );
}

export default function DesignsPage() {
  return (
    <div className="container-v py-6 md:py-12">
      <h1 className="text-2xl sm:text-3xl md:text-4xl">Mehendi designs with prices</h1>
      <Suspense fallback={<div className="mt-8 h-96 rounded bg-blush/50" />}>
        <List />
      </Suspense>
    </div>
  );
}
