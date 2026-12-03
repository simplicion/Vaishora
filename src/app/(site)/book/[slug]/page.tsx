import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BookingFlow } from "@/components/booking/BookingFlow";
import {
  cachedBundleRules,
  cachedDesigns,
  cachedLocalities,
  cachedPlacementRates,
  cachedPricingRules,
  cachedSettings,
} from "@/server/cached";
import { googleAuthConfigured } from "@/server/google-auth";
import type { StudioDesign } from "@/components/studio/types";
import { AdaptiveSkeleton } from "@/components/site/AdaptiveSkeleton";

export const metadata: Metadata = { title: "Book a mehendi artist", robots: { index: false } };

async function Flow({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [designs, rules, placementRates, bundleRules, localities, settings] = await Promise.all([
    cachedDesigns(),
    cachedPricingRules(),
    cachedPlacementRates(),
    cachedBundleRules(),
    cachedLocalities(),
    cachedSettings(),
  ]);
  const design = (designs as StudioDesign[]).find((d) => d.slug === slug);
  if (!design) notFound();
  return (
    <BookingFlow
      design={design}
      rules={rules}
      placementRates={placementRates.filter((r) => r.category_slug === design.category_slug)}
      bundleRules={bundleRules.filter((b) => b.category_slug === design.category_slug)}
      pricingSettings={{
        platform_fee_paise: settings.platform_fee_paise,
        gst_enabled: settings.gst_enabled,
        gst_rate_bp: settings.gst_rate_bp,
        advance_percent: settings.advance_percent,
      }}
      localities={localities.map((l) => ({ id: l.id, name: l.name }))}
      googleEnabled={googleAuthConfigured()}
      policy={{
        advancePercent: settings.advance_percent,
        holdMinutes: settings.hold_minutes,
        fullRefundHours: settings.cancellation.full_refund_hours,
        partialRefundHours: settings.cancellation.partial_refund_hours,
        partialRefundPercent: settings.cancellation.partial_refund_percent,
        bookingWindowDays: settings.booking_window_days,
      }}
    />
  );
}

export default function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<AdaptiveSkeleton />}>
      <Flow params={params} />
    </Suspense>
  );
}
