import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cachedArtists, cachedCategories, cachedDesigns, cachedLocalities } from "@/server/cached";
import { abs, BUSINESS_ID, CITY, clip, faqSchema, isPublicArtist, localitySlug, rupees, SITE_NAME } from "@/server/seo";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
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
  const publicArtists = artists.filter((a) => isPublicArtist(a) && a.localities.includes(locality.name));
  const artistSlugs = new Set(publicArtists.map((a) => a.slug));
  const available = (designs as StudioDesign[]).filter((d) => d.status === "active" && (!d.artist_slug || artistSlugs.has(d.artist_slug)));
  // Real "from" prices per style for this area, computed from the designs bookable here.
  const priceByCategory = categories
    .map((c) => {
      const list = available.filter((d) => d.category_slug === c.slug);
      return { slug: c.slug, name: c.name, count: list.length, from: list.length ? Math.min(...list.map((d) => d.base_price_paise)) : null };
    })
    .filter((r) => r.count > 0);
  const servedSlugs = new Set(artists.filter(isPublicArtist).flatMap((a) => a.localities));
  const nearby = localities
    .filter((l) => l.id !== locality.id && l.zone === locality.zone)
    .sort((a, b) => Number(servedSlugs.has(b.name)) - Number(servedSlugs.has(a.name)))
    .slice(0, 8);
  return { locality, artists: publicArtists, designs: available.slice(0, 8), categories, nearby, priceByCategory };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadLocality(slug);
  if (!data) return { title: "Area not found", robots: { index: false } };
  const { locality, artists } = data;
  // An area page is only worth indexing when real artists serve it; otherwise it would be a
  // near-duplicate template (a doorway page). It stays reachable and followable for people.
  const indexable = artists.length > 0;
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
    ...(indexable ? {} : { robots: { index: false, follow: true } }),
    openGraph: { title, description, url: `/hyderabad/${slug}`, siteName: SITE_NAME },
  };
}

async function LocalityContent({ params }: Params) {
  const { slug } = await params;
  const data = await loadLocality(slug);
  if (!data) notFound();
  const { locality, artists, designs, categories, nearby, priceByCategory } = data;
  const cheapest = priceByCategory.length ? Math.min(...priceByCategory.map((r) => r.from ?? Infinity)) : null;
  const artistNames = artists.map((a) => a.name);

  const faqs = [
    ...(cheapest
      ? [
          {
            q: `How much does a mehendi artist cost in ${locality.name}, ${CITY}?`,
            a: `On ${SITE_NAME}, mehendi designs bookable in ${locality.name} start from ${rupees(cheapest)}. ${priceByCategory
              .map((r) => `${r.name} from ${rupees(r.from!)}`)
              .join(", ")}. The final price depends on hand/feet coverage and the number of people, and the itemised total is shown before you pay.`,
          },
        ]
      : []),
    {
      q: `How do I book a mehendi artist at home in ${locality.name}, ${CITY}?`,
      a: `Pick any mehendi design or verified artist serving ${locality.name}, choose your hand/feet coverage and date/time slot, and confirm online with a 30% advance or pay in full online for an instant 5% discount.`,
    },
    {
      q: `Do VAISHORA mehendi artists travel to ${locality.name}?`,
      a: artists.length
        ? `Yes. ${artistNames.slice(0, 5).join(", ")}${artists.length > 5 ? ` and ${artists.length - 5} more` : ""} ${artists.length === 1 ? "serves" : "serve"} ${locality.name} (${locality.zone}, ${CITY}) and travel to your home or event venue.`
        : `${locality.name} does not have a listed artist yet. You can still request a booking: our team assigns an available artist who covers ${locality.zone}, ${CITY}, or contact us to check availability.`,
    },
    {
      q: `What mehendi styles are available in ${locality.name}?`,
      a: priceByCategory.length
        ? `Styles currently bookable in ${locality.name}: ${priceByCategory.map((r) => `${r.name} (${r.count} ${r.count === 1 ? "design" : "designs"})`).join(", ")}. Each design shows photos, a 3D hand preview and the starting price.`
        : `Browse bridal, Arabic, Indian traditional, mandala, jewelry & floral and minimal mehendi designs; each shows photos, a 3D hand preview and the starting price.`,
    },
  ];

  return (
    <div className="container-v py-8 md:py-14 space-y-12">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Service",
            name: `Mehendi artists in ${locality.name}, ${CITY}`,
            serviceType: "At-home mehendi (henna) application",
            provider: { "@id": abs(BUSINESS_ID) },
            areaServed: { "@type": "Place", name: `${locality.name}, ${CITY}`, containedInPlace: { "@type": "City", name: CITY } },
            description: `At-home bridal, Arabic, mandala and festive mehendi artists in ${locality.name}, ${CITY}.`,
            ...(cheapest ? { offers: { "@type": "AggregateOffer", priceCurrency: "INR", lowPrice: (cheapest / 100).toFixed(0), offerCount: designs.length } } : {}),
            ...(artists.length ? { availableChannel: { "@type": "ServiceChannel", serviceUrl: abs(`/hyderabad/${slug}`) } } : {}),
          },
          faqSchema(faqs),
        ]}
      />

      <div>
        <Breadcrumbs crumbs={[{ name: `${CITY} areas`, path: "/hyderabad" }, { name: locality.name, path: `/hyderabad/${slug}` }]} />
        <h1 className="mt-2 text-[2.3rem] md:text-5xl">
          Mehendi artists in {locality.name}, {CITY}
        </h1>
        <p className="mt-3 max-w-2xl text-muted leading-relaxed">
          {artists.length
            ? `${artists.length} verified mehendi ${artists.length === 1 ? "artist serves" : "artists serve"} ${locality.name} (${locality.zone}, ${CITY}) for home visits: ${artistNames.slice(0, 4).join(", ")}${artists.length > 4 ? " and more" : ""}.`
            : `Mehendi at home in ${locality.name} (${locality.zone}, ${CITY}).`}{" "}
          Preview designs on an interactive 3D hand, check live slot availability, and see the itemised price before paying.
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
            No artist has listed {locality.name} yet. <Link href="/designs" className="link">Browse designs</Link> to request a slot, and our team will assign an
            available artist covering {locality.zone}, or <Link href="/contact" className="link">contact us</Link> to check availability.
          </div>
        )}
      </section>

      {priceByCategory.length > 0 && (
        <section className="space-y-3" aria-labelledby="area-prices">
          <h2 id="area-prices" className="text-3xl">Mehendi prices in {locality.name}</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] text-left text-sm">
              <thead className="text-muted">
                <tr className="border-b hairline">
                  <th scope="col" className="py-2 pr-4 font-medium">Style</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Designs</th>
                  <th scope="col" className="py-2 font-medium">Starting from</th>
                </tr>
              </thead>
              <tbody>
                {priceByCategory.map((r) => (
                  <tr key={r.slug} className="border-b hairline">
                    <th scope="row" className="py-2 pr-4 font-medium text-plum-ink">
                      <Link href={`/designs/category/${r.slug}`} className="link">{r.name} mehendi</Link>
                    </th>
                    <td className="py-2 pr-4">{r.count}</td>
                    <td className="py-2 font-semibold text-plum">{rupees(r.from!)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">
            Starting prices of designs bookable in {locality.name}; the total depends on coverage and people. <Link href="/mehendi-price-hyderabad" className="link">Full {CITY} mehendi price list</Link>.
          </p>
        </section>
      )}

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
