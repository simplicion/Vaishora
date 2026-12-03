import { Suspense } from "react";
import { DesignStudio } from "@/components/studio/DesignStudio";
import { ArtistShowcase, FinalCta, HOME_FAQS, HomeFaq, HowItWorks, Services, WhyVaishora } from "@/components/home/Sections";
import { VideoShowcase } from "@/components/videos/VideoShowcase";
import { ReviewsSection } from "@/components/reviews/ReviewsSection";
import type { ShowcaseVideo } from "@/lib/showcase-videos";
import { youTubeId } from "@/lib/youtube";
import {
  cachedArtists,
  cachedBundleRules,
  cachedCategories,
  cachedDesigns,
  cachedHeroSlides,
  cachedPlacementRates,
  cachedPricingRules,
  cachedPublishedReviews,
  cachedReviewSummary,
  cachedSettings,
} from "@/server/cached";
import type { StudioDesign } from "@/components/studio/types";
import type { Metadata } from "next";
import { JsonLd } from "@/components/site/JsonLd";
import { faqSchema } from "@/server/seo";

export const metadata: Metadata = {
  title: { absolute: "Mehendi Artist at Home in Hyderabad — Bridal & Arabic Mehendi | VAISHORA" },
  description:
    "Book verified mehendi artists at home in Hyderabad. Bridal, Arabic, mandala and minimal mehendi designs with 3D previews and itemised prices before you pay.",
  alternates: { canonical: "/" },
  openGraph: { url: "/", title: "Mehendi artists at home in Hyderabad — VAISHORA" },
};

/** Homepage FAQ structured data — the same questions and answers rendered visibly in <HomeFaq />. */
function HomeFaqSchema() {
  return <JsonLd data={faqSchema(HOME_FAQS)} />;
}

async function Studio() {
  const [designs, categories, heroSlides, placementRates, bundleRules, pricingRules, settings] = await Promise.all([
    cachedDesigns(),
    cachedCategories(),
    cachedHeroSlides(),
    cachedPlacementRates(),
    cachedBundleRules(),
    cachedPricingRules(),
    cachedSettings(),
  ]);
  const pricingSettings = {
    gst_enabled: settings.gst_enabled,
    gst_rate_bp: settings.gst_rate_bp,
    advance_percent: settings.advance_percent,
    platform_fee_paise: settings.platform_fee_paise,
  };
  return (
    <DesignStudio
      designs={designs as StudioDesign[]}
      categories={categories}
      heroSlides={heroSlides}
      placementRates={placementRates}
      bundleRules={bundleRules}
      pricingRules={pricingRules}
      pricingSettings={pricingSettings}
    />
  );
}

async function ServicesSection() {
  const designs = (await cachedDesigns()) as StudioDesign[];
  return <Services designs={designs} />;
}

/** Videos artists attached to their approved designs; the row is hidden until there are any. */
async function Videos() {
  const designs = (await cachedDesigns()) as StudioDesign[];
  const own: ShowcaseVideo[] = designs.flatMap((d) => {
    const id = youTubeId(d.video_url);
    return id && d.artist_name
      ? [
          {
            platform: "youtube" as const,
            ref: id,
            url: `https://www.youtube.com/watch?v=${id}`,
            title: d.name,
            creator: d.artist_name,
            creatorUrl: d.artist_slug ? `/artists/${d.artist_slug}` : undefined,
            ownWork: true,
          },
        ]
      : [];
  });
  return own.length ? <VideoShowcase videos={own.slice(0, 12)} /> : null;
}

async function Artists() {
  const artists = await cachedArtists();
  return <ArtistShowcase artists={artists} />;
}

async function Reviews() {
  const [reviews, summary] = await Promise.all([cachedPublishedReviews(9), cachedReviewSummary()]);
  return <ReviewsSection reviews={reviews} summary={summary} />;
}

function StudioSkeleton() {
  return (
    <div className="container-v py-10 max-w-4xl mx-auto text-center" aria-hidden>
      <div className="mx-auto h-5 w-48 rounded bg-blush" />
      <div className="mx-auto mt-3 h-12 w-3/4 max-w-lg rounded bg-blush" />
      <div className="mx-auto mt-2 h-5 w-1/2 rounded bg-blush" />
      <div className="mt-8 aspect-[16/9] w-full max-h-[460px] rounded-[var(--radius-lg)] bg-plum/20" />
      <div className="mt-6 flex justify-center gap-3">
        <div className="h-11 w-36 rounded bg-blush" />
        <div className="h-11 w-36 rounded bg-blush" />
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      <HomeFaqSchema />

      {/* 1. Hero (Eyebrow + Single-line headline + Video Carousel + CTA buttons) & Choose a Design */}
      <Suspense fallback={<StudioSkeleton />}>
        <Studio />
      </Suspense>

      {/* 2. Featured Artists — positioned directly below the design section */}
      <Suspense fallback={<div className="h-96" />}>
        <Artists />
      </Suspense>

      {/* 3. Services We Provide */}
      <Suspense fallback={<div className="h-96" />}>
        <ServicesSection />
      </Suspense>

      {/* 4. How It Works */}
      <HowItWorks />

      {/* 5. Why VAISHORA */}
      <WhyVaishora />

      {/* 6. Artist Videos (if available) */}
      <Suspense fallback={null}>
        <Videos />
      </Suspense>

      {/* 7. Customer Reviews */}
      <Suspense fallback={null}>
        <Reviews />
      </Suspense>

      {/* 8. AEO FAQ */}
      <HomeFaq />

      {/* 9. Final CTA */}
      <FinalCta />
    </>
  );
}
