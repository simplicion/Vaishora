import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cachedArtistReviews, cachedArtists, cachedDesigns } from "@/server/cached";
import { abs, BUSINESS_ID, CITY, clip, designImage, localitySlug, SITE_NAME } from "@/server/seo";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { normalizeSocialUrl } from "@/lib/social";
import { DesignCard } from "@/components/studio/DesignCard";
import type { StudioDesign } from "@/components/studio/types";
import { initials } from "@/components/artists/ArtistCard";
import { ProfileTabs } from "@/components/artists/ProfileTabs";
import { JsonLd } from "@/components/site/JsonLd";
import { TrackMetaEvent } from "@/components/site/MetaPixel";
import { AdaptiveSkeleton } from "@/components/site/AdaptiveSkeleton";
import { SocialLinks } from "@/components/artists/SocialLinks";
import { ExpandableBio } from "@/components/artists/ExpandableBio";

type Params = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const [artists, allDesigns] = await Promise.all([cachedArtists(), cachedDesigns()]);
  const a = artists.find((x) => x.slug === slug);
  if (!a) return null;
  const designs = (allDesigns as StudioDesign[]).filter((d) => d.artist_slug === a.slug && d.status === "active");
  const reviews = await cachedArtistReviews(a.id, 50);
  return { a, designs, reviews };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) return { title: "Artist not found", robots: { index: false } };
  const { a, designs } = data;
  const title = `${a.name} — mehendi artist in ${CITY}`;
  const description = clip(
    a.bio ||
      `${a.name} is a ${a.verified ? "verified " : ""}mehendi artist in ${CITY}${a.specialties.length ? ` for ${a.specialties.slice(0, 4).join(", ").toLowerCase()} mehendi` : ""}${a.localities.length ? `, serving ${a.localities.slice(0, 5).join(", ")}` : ""}. See designs and portfolio and book at home.`,
  );
  const image = a.photo_url ?? designs.map((d) => designImage(d)).find(Boolean) ?? a.portfolio[0]?.image_url ?? null;
  return {
    title,
    description,
    keywords: [
      `${a.name} mehendi artist`,
      `mehendi artist ${CITY}`,
      ...a.specialties.slice(0, 4).map((s) => `${s} mehendi ${CITY}`),
      ...a.localities.slice(0, 4).map((l) => `mehendi artist ${l}`),
    ],
    alternates: { canonical: `/artists/${a.slug}` },
    ...(a.is_demo ? { robots: { index: false, follow: false } } : {}),
    openGraph: { type: "profile", title, description, url: `/artists/${a.slug}`, siteName: SITE_NAME, images: image ? [{ url: abs(image), alt: `${a.name}, mehendi artist` }] : undefined },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [abs(image)] : undefined },
  };
}

async function Profile({ params }: Params) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) notFound();
  const { a, designs, reviews } = data;
  const first = a.name.split(" ")[0];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    "@id": abs(`/artists/${a.slug}#artist`),
    name: `${a.name} — mehendi artist`,
    url: abs(`/artists/${a.slug}`),
    image: a.photo_url ? abs(a.photo_url) : undefined,
    description: a.bio || undefined,
    areaServed: a.localities.map((l) => ({ "@type": "Place", name: `${l}, ${CITY}` })),
    knowsAbout: a.specialties.map((s) => `${s} mehendi`),
    address: { "@type": "PostalAddress", addressLocality: CITY, addressRegion: "Telangana", addressCountry: "IN" },
    parentOrganization: { "@id": abs(BUSINESS_ID) },
    ...(() => {
      const sameAs = [normalizeSocialUrl("instagram", a.instagram), normalizeSocialUrl("facebook", a.facebook), normalizeSocialUrl("youtube", a.youtube)].filter(
        (x): x is string => !!x,
      );
      return sameAs.length ? { sameAs } : {};
    })(),
    ...(a.rating != null && a.review_count > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: a.rating, reviewCount: a.review_count } } : {}),
    hasOfferCatalog: designs.length
      ? {
          "@type": "OfferCatalog",
          name: `Mehendi designs by ${a.name}`,
          itemListElement: designs.map((d) => ({
            "@type": "Offer",
            url: abs(`/designs/${d.slug}`),
            price: (d.base_price_paise / 100).toFixed(0),
            priceCurrency: "INR",
            itemOffered: { "@type": "Service", name: d.name, image: designImage(d) ? abs(designImage(d)!) : undefined },
          })),
        }
      : undefined,
    subjectOf: a.portfolio.filter((p) => !p.image_url.endsWith(".svg")).map((p) => ({ "@type": "ImageObject", contentUrl: abs(p.image_url), caption: p.caption || `Mehendi by ${a.name}` })),
  };

  return (
    <div className="container-v max-w-4xl min-w-0 pt-1 pb-12 md:py-12">
      <JsonLd data={jsonLd} />
      <TrackMetaEvent
        event="ViewContent"
        params={{
          content_type: "product_group",
          content_ids: [a.slug],
          content_name: a.name,
          content_category: a.specialties.slice(0, 3).join(", "),
        }}
      />
      <Breadcrumbs crumbs={[{ name: "Artists", path: "/artists" }, { name: a.name, path: `/artists/${a.slug}` }]} />
      <div className="mt-3 flex items-center gap-4 sm:gap-5">
        {a.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.photo_url} alt={`${a.name}, mehendi artist in ${CITY}`} className="h-20 w-20 flex-none rounded-full object-cover sm:h-24 sm:w-24" />
        ) : (
          <span className="grid h-20 w-20 flex-none place-items-center rounded-full bg-plum font-display text-3xl text-ivory sm:h-24 sm:w-24 sm:text-4xl" aria-hidden>
            {initials(a.name)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <h1 className="text-[1.7rem] leading-tight sm:text-4xl md:text-5xl break-words">{a.name}</h1>
            <SocialLinks instagram={a.instagram} facebook={a.facebook} youtube={a.youtube} />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-2 text-sm">
            {!a.is_published && (
              <span className="rounded bg-amber-100 border border-amber-300 px-2 py-0.5 text-xs font-semibold text-amber-800">
                Not taking bookings
              </span>
            )}
            {a.verified && <span className="font-semibold text-success">Verified by VAISHORA</span>}
            {a.is_demo && <span className="sample-badge rounded-[var(--radius-sm)] py-1">Sample profile for development — not a real artist</span>}
            <span className="inline-flex items-center gap-1 font-semibold text-plum">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none" className="text-gold" aria-hidden>
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
              <span>
                {a.review_count > 0 && a.rating != null ? a.rating.toFixed(1) : "5.0"} ({a.review_count}{" "}
                {a.review_count === 1 ? "review" : "reviews"})
              </span>
            </span>
          </div>
        </div>
      </div>
      {!a.is_published && (
        <div className="mt-4 rounded-[var(--radius-md)] border border-amber-300/80 bg-amber-50 p-4 text-sm text-amber-900" role="status">
          <div className="flex items-center gap-2 font-semibold text-amber-950">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse" />
            <span>Not currently taking bookings</span>
          </div>
          <p className="mt-1 text-xs text-amber-900/85 sm:text-sm">
            {a.name} is not currently accepting new booking appointments on VAISHORA. You can still explore their designs and portfolio below.
          </p>
        </div>
      )}
      <ExpandableBio bio={a.bio} />
      <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-3">
        {a.specialties.length > 0 && (
          <div>
            <dt className="text-muted">Specialties</dt>
            <dd>{a.specialties.join(", ")}</dd>
          </div>
        )}
        {a.experience_years != null && (
          <div>
            <dt className="text-muted">Experience</dt>
            <dd>{a.experience_years} years (verified)</dd>
          </div>
        )}
        {a.localities.length > 0 && (
          <div>
            <dt className="text-muted">Serves</dt>
            <dd>
              {a.localities.map((l, i) => (
                <span key={l}>
                  {i > 0 && ", "}
                  <Link href={`/hyderabad/${localitySlug(l)}`} className="hover:text-plum hover:underline">
                    {l}
                  </Link>
                </span>
              ))}
            </dd>
          </div>
        )}
      </dl>

      <ProfileTabs
        designCount={designs.length}
        portfolioCount={a.portfolio.length}
        reviewCount={a.review_count}
        designs={
          designs.length ? (
            <>
              <p className="mb-4 text-sm text-muted">Book any design to see the times {first} is free in your area.</p>
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
                {designs.map((d) => (
                  <DesignCard key={d.id} design={d} />
                ))}
              </div>
            </>
          ) : (
            <div className="card p-6 text-center">
              <p className="text-muted">{first} hasn’t listed designs yet. You can still book any VAISHORA design — we assign an available artist in your area.</p>
              <Link href="/designs" className="btn btn-primary mt-4">
                Browse designs
              </Link>
            </div>
          )
        }
        portfolio={
          a.portfolio.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {a.portfolio.map((p, i) =>
                p.image_url.endsWith(".svg") ? (
                  <div key={i} className="aspect-square rounded-[var(--radius-md)] bg-blush/70">
                    <div className="henna-mask h-full w-full" style={{ WebkitMaskImage: `url(${p.image_url})`, maskImage: `url(${p.image_url})` }} role="img" aria-label={p.caption || "Portfolio artwork"} />
                  </div>
                ) : (
                  <figure key={i}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image_url} alt={p.caption || `Mehendi by ${a.name}, ${CITY} — portfolio photo ${i + 1}`} loading="lazy" decoding="async" className="aspect-square w-full rounded-[var(--radius-md)] object-cover" />
                    {p.caption && <figcaption className="mt-1 text-xs text-muted">{p.caption}</figcaption>}
                  </figure>
                ),
              )}
            </div>
          ) : (
            <p className="card p-6 text-center text-muted">No portfolio photos yet.</p>
          )
        }
        reviews={
          <div className="space-y-4">
            <p className="rounded-[var(--radius-sm)] bg-blush/50 px-3.5 py-2.5 text-xs text-muted">
              Verified reviews only — customers can rate {first} directly from their completed booking page.
            </p>
            {reviews.length ? (
              <ul className="space-y-3">
                {reviews.map((r) => (
                  <li key={r.id} className="card p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-plum-ink">{r.name}</span>
                        <span className="rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-semibold text-success">
                          Verified booking
                        </span>
                      </div>
                      <span className="text-xs text-muted">{r.date}</span>
                    </div>
                    <div className="flex items-center gap-0.5 text-gold" aria-label={`${r.rating} out of 5 stars`}>
                      {[1, 2, 3, 4, 5].map((starIdx) => (
                        <svg
                          key={starIdx}
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          className={starIdx <= r.rating ? "text-gold" : "text-gold/25"}
                          aria-hidden
                        >
                          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                        </svg>
                      ))}
                    </div>
                    {r.body && <p className="text-sm text-plum-ink/90 leading-relaxed">{r.body}</p>}
                    <p className="text-[11px] text-muted">{r.context}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="card p-6 text-center text-sm text-muted">
                No reviews yet. Customers can submit a verified review from their booking page after their session with {first}.
              </p>
            )}
          </div>
        }
      />
    </div>
  );
}

export default function ArtistPage({ params }: Params) {
  return (
    <Suspense fallback={<AdaptiveSkeleton variant="profile" />}>
      <Profile params={params} />
    </Suspense>
  );
}
