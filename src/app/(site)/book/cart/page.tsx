import { Suspense } from "react";
import type { Metadata } from "next";
import { BulkBookingFlow } from "@/components/booking/BulkBookingFlow";
import {
  cachedBundleRules,
  cachedDesigns,
  cachedLocalities,
  cachedPlacementRates,
  cachedPricingRules,
  cachedSettings,
} from "@/server/cached";
import { googleAuthConfigured } from "@/server/google-auth";

export const metadata: Metadata = {
  title: "Bulk booking cart",
  description: "Customize multiple mehendi designs and check out together in Hyderabad.",
  robots: { index: false },
};

async function BulkCartContent() {
  const [designs, rules, placementRates, bundleRules, localities, settings] = await Promise.all([
    cachedDesigns(),
    cachedPricingRules(),
    cachedPlacementRates(),
    cachedBundleRules(),
    cachedLocalities(),
    cachedSettings(),
  ]);
  const googleEnabled = googleAuthConfigured();

  return (
    <BulkBookingFlow
      designs={designs}
      rules={rules}
      placementRates={placementRates}
      bundleRules={bundleRules}
      localities={localities}
      settings={settings}
      googleEnabled={googleEnabled}
    />
  );
}

export default function BulkCartPage() {
  return (
    <Suspense
      fallback={
        <div className="container-page py-10 space-y-4">
          <div className="sk h-10 w-64 rounded-[var(--radius-sm)]" />
          <div className="sk h-56 w-full rounded-[var(--radius-md)]" />
        </div>
      }
    >
      <BulkCartContent />
    </Suspense>
  );
}
