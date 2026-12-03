import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cachedArtists, cachedCategories, cachedDesigns, cachedLocalities } from "@/server/cached";
import { abs, CITY, clip, localitySlug, SITE_NAME } from "@/server/seo";
import { ArtistCard } from "@/components/artists/ArtistCard";
import { DesignCard } from "@/components/studio/DesignCard";
import type { StudioDesign } from "@/components/studio/types";
import { JsonLd } from "@/components/site/JsonLd";
import { AdaptiveSkeleton } from "@/components/site/AdaptiveSkeleton";

type Params = { params: Promise<{ slug: string }> };

async function loadLocality(slug: string) {
  const [localities, artists, designs, categories] = await Promise.all([
    cachedLocalities(),
    cachedArtists(),
    cachedDesigns(),
    cachedCategories(),
  ]);
  const locality = localities.find((l) => localitySlug(l.name) === slug);
  if (!locality) return null;
  const publicArtists = artists.filter((a) => !a.is_demo && a.is_published && a.localities.includes(locality.name));
  const artistSlugs = new Set(publicArtists.map((a) => a.slug));
  const matchingDesigns = (designs as StudioDesign[])
    .filter((d) => d.status === "active" && (!d.artist_slug || artistSlugs.has(d.artist_slug)))
    .slice(0, 8);
  const nearby = localities.filter((l) => l.id !== locality.id && l.zone === locality.zone).slice(0, 8);
  return { locality, artists: publicArtists, designs: matchingDesigns, categories, nearby };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadLocality(slug);
  if (!data) return { title: "Area not found", robots: { index: false } };
  const { locality, artists } = data;
  const title = `Mehendi artist in ${locality.name}, ${CITY} — book at home`;
  const description = clip(
    `Book ${artists.length > 0 ? `${artists.length}+ verified ` : "verified "}mehendi artists in ${locality.name}, ${CITY} for bridal, Arabic, mandala and festive mehendi at home with transparent prices.`,
  );
  return {
    title,
    description,
    keywords: [
      `mehendi artist ${locality.name}`,
      `mehendi artist in ${locality.name} ${CITY}`,
      `bridal mehendi ${locality.name}`,
      `henna artist ${locality.name}`,
      `mehendi artist ${CITY}`,
    ],
    alternates: { canonical: `/hyderabad/${slug}` },
    openGraph: { title, description, url: `/hyderabad/${slug}`, siteName: SITE_NAME },
  };
}

async function LocalityContent({ params }: Params) {
  const { slug } = await params;
  const data = await loadLocality(slug);
  if (!data) notFound();
  const { locality, artists, designs, categories, nearby } = data;

  const faqs = [
    {
      q: `How do I book a mehendi artist at home in ${locality.name}, ${CITY}?`,
      a: `Pick any mehendi design or verified artist serving ${locality.name}, choose your hand/feet coverage and date/time slot, and confirm online with a 30% advance or pay in full online for an instant 5% discount.`,
    },
    {
      q: `Do VAISHORA mehendi artists travel to ${locality.name}?`,
      a: `Yes. Every artist listed on this page serves ${locality.name} (${locality.zone}, ${CITY}) and comes directly to your home or event venue.`,
    },
    {
      q: `What mehendi styles are available in ${locality.name}?`,
      a: `You can book bridal mehendi, Arabic mehendi, Indian traditional, mandala, jewelry & floral, and minimal modern designs with transparent per-hand and per-person pricing.`,
    },
  ];

  return (
    <div className="container-v py-8 md:py-14 space-y-12">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: abs("/") },
              { "@type": "ListItem", position: 2, name: CITY, item: abs("/hyderabad") },
              { "@type": "ListItem", position: 3, name: locality.name, item: abs(`/hyderabad/${slug}`) },
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "Service",
            name: `Mehendi artists in ${locality.name}, ${CITY}`,
            provider: { "@id": abs("/#business") },
            areaServed: { "@type": "Place", name: `${locality.name}, ${CITY}` },
            description: `At-home bridal, Arabic, mandala and festive mehendi artists in ${locality.name}, ${CITY}.`,
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faqs.map((f) => ({
              "@type": "Question",
              name: f.q,
              acceptedAnswer: { "@type": "Answer", text: f.a },
            })),
          },
        ]}
      />

      <div>
        <nav aria-label="Breadcrumb" className="text-sm">
          <Link href="/hyderabad" className="link">All {CITY} areas</Link>
        </nav>
        <h1 className="mt-2 text-[2.3rem] md:text-5xl">
          Mehendi artists in {locality.name}, {CITY}
        </h1>
        <p className="mt-3 max-w-2xl text-muted leading-relaxed">
          Book verified mehendi artists for home visits in {locality.name} ({locality.zone}, {CITY}). Preview designs on an interactive 3D hand, check live slot availability, and see transparent prices before paying.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {categories.map((c) => (
            <Link key={c.slug} href={`/designs/category/${c.slug}`} className="btn btn-secondary btn-sm">
              {c.name}
            </Link>
          ))}
        </div>
      </div>

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-3xl">Verified artists serving {locality.name}</h2>
          <Link href={`/artists?area=${encodeURIComponent(locality.name)}`} className="link text-sm">
            Filter all artists
          </Link>
        </div>
        {artists.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {artists.map((a) => (
              <ArtistCard key={a.id} artist={a} />
            ))}
          </div>
        ) : (
          <div className="card p-6 text-sm text-muted">
            Studio-matched mehendi artists are available for {locality.name}.{" "}
            <Link href="/designs" className="link">Browse designs</Link> to book your preferred slot.
          </div>
        )}
      </section>

      {designs.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-3xl">Popular mehendi designs for {locality.name}</h2>
            <Link href="/designs" className="link text-sm">Browse all designs</Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {designs.map((d) => (
              <DesignCard key={d.slug} design={d} />
            ))}
          </div>
        </section>
      )}

      <section className="card p-6 space-y-4">
        <h2 className="text-2xl text-plum">Frequently asked questions — {locality.name}</h2>
        <dl className="space-y-4">
          {faqs.map((f) => (
            <div key={f.q}>
              <dt className="font-semibold text-plum-ink">{f.q}</dt>
              <dd className="mt-1 text-sm text-muted leading-relaxed">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      {nearby.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-2xl">Nearby {CITY} localities</h2>
          <div className="flex flex-wrap gap-2">
            {nearby.map((n) => (
              <Link key={n.id} href={`/hyderabad/${localitySlug(n.name)}`} className="rounded-full border hairline px-3.5 py-1.5 text-sm hover:border-plum hover:bg-blush/40">
                {n.name}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function LocalityPage({ params }: Params) {
  return (
    <Suspense fallback={<AdaptiveSkeleton variant="artists" />}>
      <LocalityContent params={params} />
    </Suspense>
  );
}
