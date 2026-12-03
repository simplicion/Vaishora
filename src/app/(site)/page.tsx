import { Suspense } from "react";
import { DesignStudio } from "@/components/studio/DesignStudio";
import { ArtistShowcase, FinalCta, HomeFaq, HowItWorks, Services, WhyVaishora } from "@/components/home/Sections";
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
import { abs, CITY, SITE_NAME } from "@/server/seo";
import { getSettings } from "@/server/settings";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Organization + WebSite (sitelinks search) structured data. */
async function SiteSchema() {
  "use cache";
  const s = await getSettings();
  return (
    <JsonLd
      data={[
        {
          "@context": "https://schema.org",
          "@type": "BeautySalon",
          "@id": abs("/#business"),
          name: SITE_NAME,
          url: abs("/"),
          logo: abs("/brand/emblem.png"),
          image: abs("/opengraph-image"),
          description: `Book a verified mehendi artist at home in ${CITY}: bridal, Arabic, mandala and minimal mehendi with transparent prices.`,
          areaServed: { "@type": "City", name: CITY },
          address: { "@type": "PostalAddress", addressLocality: CITY, addressRegion: "Telangana", addressCountry: "IN" },
          priceRange: "₹₹",
          ...(s.support.phone ? { telephone: s.support.phone } : {}),
          ...(s.support.email ? { email: s.support.email } : {}),
        },
        {
          "@context": "https://schema.org",
          "@type": "WebSite",
          "@id": abs("/#website"),
          name: SITE_NAME,
          url: abs("/"),
          inLanguage: "en-IN",
          publisher: { "@id": abs("/#business") },
        },
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: "How much does a mehendi artist in Hyderabad cost?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Prices depend on the design style, hand or feet coverage, and number of people. VAISHORA shows the exact itemised price upfront before you book — from minimal and Arabic designs to full bridal packages.",
              },
            },
            {
              "@type": "Question",
              name: "Do VAISHORA mehendi artists come to my home in Hyderabad?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Yes. Every artist on VAISHORA travels to your home or event venue across Hyderabad, including Jubilee Hills, Banjara Hills, Gachibowli, Kondapur, Madhapur, Kukatpally, and nearby areas.",
              },
            },
            {
              "@type": "Question",
              name: "How does payment work when booking a mehendi artist?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "You can either pay a 30% advance online via Razorpay and pay the remaining 70% to the artist after work, or pay 100% online at checkout for an instant 5% discount.",
              },
            },
            {
              "@type": "Question",
              name: "Can I preview how a mehendi design looks before booking?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Yes. You can browse real artist photos and turn designs on an interactive 3D hand to check front-palm, back-of-hand, and feet placement before choosing your slot.",
              },
            },
          ],
        },
      ]}
    />
  );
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
      <Suspense fallback={null}>
        <SiteSchema />
      </Suspense>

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
