import { Suspense } from "react";
import Link from "next/link";
import { AddToCartButton } from "@/components/cart/AddToCartButton";
import { TrackMetaEvent } from "@/components/site/MetaPixel";
import { notFound } from "next/navigation";
import { DesignCard } from "@/components/studio/DesignCard";
import { DesignMedia } from "@/components/studio/DesignMedia";
import { StudioDesign } from "@/components/studio/types";
import { cachedDesigns, cachedFeatures } from "@/server/cached";
import { placementShortLabel } from "@/lib/pricing";
import { formatPaise } from "@/lib/money";
import { AdaptiveSkeleton } from "@/components/site/AdaptiveSkeleton";
import type { Metadata } from "next";
import { JsonLd } from "@/components/site/JsonLd";
import { abs, BUSINESS_ID, CITY, designDescription, designImage, localitySlug, SITE_NAME } from "@/server/seo";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { youTubeId, youTubeThumb } from "@/lib/youtube";

async function findDesign(slug: string) {
  const designs = (await cachedDesigns()) as StudioDesign[];
  return { designs, d: designs.find((x) => x.slug === slug) };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { d } = await findDesign(slug);
  if (!d) return { title: "Design not found", robots: { index: false } };
  const title = `${d.name} — ${d.category_name} mehendi design${d.artist_name ? ` by ${d.artist_name}` : ""}`;
  const description = designDescription(d);
  const img = designImage(d);
  const images = img ? [{ url: abs(img), alt: `${d.name} mehendi design` }] : undefined;
  return {
    title,
    description,
    alternates: { canonical: `/designs/${d.slug}` },
    keywords: [`${d.category_name} mehendi`, `${d.name} mehendi design`, `mehendi artist ${CITY}`, "mehendi design price"],
    openGraph: { type: "website", title, description, url: `/designs/${d.slug}`, siteName: SITE_NAME, images },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, images: images?.map((i) => i.url) },
  };
}

function designSchema(d: StudioDesign) {
  const url = abs(`/designs/${d.slug}`);
  const images = [...(d.photos ?? []), d.assets.palm_photo, d.assets.back_photo, d.assets.palm, d.assets.back, d.assets.feet].filter((x): x is string => !!x).map(abs);
  const vid = youTubeId(d.video_url);
  const description = designDescription(d);
  return [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      "@id": `${url}#design`,
      name: `${d.name} mehendi design`,
      description,
      image: images,
      category: `${d.category_name} mehendi`,
      brand: { "@type": "Brand", name: SITE_NAME },
      ...(d.artist_name && d.artist_slug ? { creator: { "@type": "Person", name: d.artist_name, url: abs(`/artists/${d.artist_slug}`) } } : {}),
      offers: {
        "@type": "Offer",
        url,
        price: (d.base_price_paise / 100).toFixed(0),
        priceCurrency: "INR",
        availability: d.status === "unavailable" ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
        areaServed: { "@type": "City", name: CITY },
        seller: { "@id": abs(BUSINESS_ID) },
      },
      ...(vid
        ? {
            subjectOf: {
              "@type": "VideoObject",
              name: `${d.name} — mehendi design video`,
              description,
              thumbnailUrl: youTubeThumb(vid),
              embedUrl: `https://www.youtube.com/embed/${vid}`,
              contentUrl: `https://www.youtube.com/watch?v=${vid}`,
            },
          }
        : {}),
    },
  ];
}

const REGION_LABEL = { palm: "Palm", back: "Back of hand", palm_back: "Palm and back", feet: "Feet" } as const;

async function Detail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [{ designs, d }, features] = await Promise.all([findDesign(slug), cachedFeatures()]);
  if (!d) notFound();
  const related = designs.filter((x) => x.slug !== d.slug && (x.category_slug === d.category_slug || x.featured)).slice(0, 4);
  return (
    <>
      <JsonLd data={designSchema(d)} />
      <TrackMetaEvent
        event="ViewContent"
        params={{
          content_type: "product",
          content_ids: [d.slug],
          content_name: d.name,
          content_category: d.category_name,
          value: d.base_price_paise / 100,
          currency: "INR",
        }}
      />
      <Breadcrumbs
        className="container-v pt-1 md:pt-4"
        crumbs={[
          { name: "Designs", path: "/designs" },
          { name: d.category_name, path: `/designs/category/${d.category_slug}` },
          { name: d.name, path: `/designs/${d.slug}` },
        ]}
      />
      <div className="container-v grid min-w-0 gap-6 pb-20 md:gap-8 md:pb-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] short-land:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)]">
        <div className="arch relative min-w-0 h-[clamp(260px,52svh,600px)] overflow-hidden bg-plum lg:h-[72svh] lg:max-h-[640px] short-land:sticky short-land:top-[calc(var(--header-h)+8px)] short-land:h-[calc(100svh-var(--header-h)-16px)]">
          <div aria-hidden className="pointer-events-none absolute inset-[7px] arch border border-gold/35" />
          <DesignMedia
            name={d.name}
            slug={d.slug}
            region={d.region}
            photos={d.photos}
            videoUrl={d.video_url}
            assets={d.assets}
            has3D={features.show_3d_preview}
            custom={!!d.artist_name}
            className="absolute inset-0"
          />
        </div>
        <div className="min-w-0 lg:pt-4">
          <Link href={`/designs/category/${d.category_slug}`} className="text-sm font-semibold text-rose-deep hover:underline">
            {d.category_name} mehendi
          </Link>
          <h1 className="mt-1 text-[2.6rem] md:text-6xl break-words">{d.name}</h1>
          {d.artist_name && d.artist_slug && (
            <p className="mt-2 text-sm break-words">
              By{" "}
              <Link href={`/artists/${d.artist_slug}`} className="link font-semibold">
                {d.artist_name}
              </Link>
            </p>
          )}
          <p className="mt-3 text-base text-muted md:mt-4 md:text-[1.05rem] break-words whitespace-pre-wrap">{d.description}</p>
          <dl className="mt-6 grid grid-cols-2 min-w-0 gap-x-4 sm:gap-x-6 gap-y-4 border-y hairline py-5">
            <div className="min-w-0">
              <dt className="text-xs text-muted">{d.pricing_mode === "custom" ? "Package price" : "Starting from"}</dt>
              <dd className="text-2xl font-semibold text-plum">{formatPaise(d.base_price_paise)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted">Applies on</dt>
              <dd className="font-semibold break-words">
                {d.supported_placements?.length
                  ? d.supported_placements.map(placementShortLabel).join(", ")
                  : REGION_LABEL[d.region]}
              </dd>
            </div>
          </dl>

          {d.localities && d.localities.length > 0 && (
            <p className="mt-3 text-sm text-muted">
              <span className="font-medium text-plum-ink">Service areas in {CITY}:</span>{" "}
              {d.localities.slice(0, 8).map((l, i) => (
                <span key={l}>
                  {i > 0 && ", "}
                  <Link href={`/hyderabad/${localitySlug(l)}`} className="hover:text-plum hover:underline">
                    {l}
                  </Link>
                </span>
              ))}
              {d.localities.length > 8 ? ` +${d.localities.length - 8} more` : ""}
            </p>
          )}
          {d.includes && (
            <p className="mt-3 text-sm break-words">
              <span className="text-muted">Includes:</span> {d.includes}
            </p>
          )}
          <p className="mt-3 text-sm text-muted">Mehendi stains deepen over 24–48 hours; final colour varies with skin and aftercare.</p>
          {d.status === "unavailable" || (d.artist_id && d.artist_is_published === false) ? (
            <div className="mt-6 rounded-[var(--radius-md)] border border-amber-300/80 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-semibold text-amber-950 flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
                <span>
                  {d.artist_id && d.artist_is_published === false
                    ? `${d.artist_name || "The artist"} is not currently taking bookings`
                    : "This design is currently unavailable for booking"}
                </span>
              </p>
              <p className="mt-1 text-xs text-amber-800 sm:text-sm">
                {d.artist_id && d.artist_is_published === false
                  ? "This artist has paused accepting new bookings. You can still browse designs or explore our catalogue for available artists."
                  : "Check back later or explore other designs in our catalogue."}
              </p>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
              <AddToCartButton design={d} variant="button" className="w-full justify-center whitespace-nowrap sm:w-auto" />
              <Link href={`/book/${d.slug}`} className="btn btn-primary w-full justify-center whitespace-nowrap sm:w-auto">
                Book this design
              </Link>
            </div>
          )}
        </div>
      </div>
      {related.length > 0 && (
        <section className="container-v pt-4 pb-24 md:pb-16" aria-labelledby="related">
          <h2 id="related" className="text-3xl md:text-4xl">You may also like</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {related.map((r) => (
              <DesignCard key={r.slug} design={r} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export default function DesignPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<AdaptiveSkeleton />}>
      <Detail params={params} />
    </Suspense>
  );
}
