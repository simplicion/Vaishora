import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireArtist } from "@/server/artist-auth";
import { cachedBundleRules, cachedCategories, cachedPlacementRates, cachedSettings } from "@/server/cached";
import { getFeatures } from "@/server/features";
import { DesignForm } from "@/components/artist/DesignForm";
import { NotActiveNotice, PageHeader } from "@/components/artist/ui";
import { saveArtistDesignAction } from "../../../actions";
import { AdaptiveSkeleton } from "@/components/artist/AdaptiveSkeleton";

export const metadata: Metadata = { title: "Add a design" };

async function NewDesign() {
  await connection();
  const a = await requireArtist();
  const [categories, rates, bundles, settings, features] = await Promise.all([
    cachedCategories(),
    cachedPlacementRates(),
    cachedBundleRules(),
    cachedSettings(),
    getFeatures(),
  ]);
  return (
    <>
      <PageHeader title="Add a design" subtitle="Upload photos, pick the style and applying locations." back={{ href: "/artist-portal/designs", label: "Designs" }} />
      {a.status === "active" ? (
        <DesignForm
          action={saveArtistDesignAction}
          categories={categories}
          rates={rates}
          bundles={bundles}
          marginBp={a ? settings.platform_margin_bp : 1500}
          advancePercent={settings.advance_percent}
          show3DPreview={features.artist_3d_preview}
        />
      ) : (
        <NotActiveNotice status={a.status} phone={settings.support.phone} />
      )}
    </>
  );
}

export default function NewDesignPage() {
  return (
    <Suspense fallback={<AdaptiveSkeleton />}>
      <NewDesign />
    </Suspense>
  );
}
