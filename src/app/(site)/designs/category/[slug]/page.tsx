import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cachedCategories, cachedDesigns } from "@/server/cached";
import { abs, CITY, clip, designImage, faqSchema, rupees, SITE_NAME } from "@/server/seo";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { DesignCard } from "@/components/studio/DesignCard";
import type { StudioDesign } from "@/components/studio/types";
import { JsonLd } from "@/components/site/JsonLd";
import { AdaptiveSkeleton } from "@/components/site/AdaptiveSkeleton";

type Params = { params: Promise<{ slug: string }> };

async function loadCategory(slug: string) {
  const [categories, allDesigns] = await Promise.all([cachedCategories(), cachedDesigns()]);
  const category = categories.find((c) => c.slug === slug);
  if (!category) return null;
  const designs = (allDesigns as StudioDesign[]).filter((d) => d.category_slug === slug && d.status !== "unavailable");
  const minPrice = designs.length ? Math.min(...designs.map((d) => d.base_price_paise)) : null;
  return { category, designs, minPrice, categories };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadCategory(slug);
  if (!data) return { title: "Category not found", robots: { index: false } };
  const { category, designs, minPrice } = data;
  const fromText = minPrice ? ` from ₹${Math.round(minPrice / 100).toLocaleString("en-IN")}` : "";
  const title = `${category.name} mehendi designs in ${CITY}${fromText}`;
  const description = clip(
    `${category.description || `Explore ${category.name.toLowerCase()} mehendi designs by verified ${CITY} artists.`} ${designs.length} designs${fromText} with 3D hand preview and at-home booking in ${CITY}.`,
  );
  const firstImg = designs.map((d) => designImage(d)).find(Boolean);
  return {
    title,
    description,
    keywords: [
      `${category.name} mehendi`,
      `${category.name} mehendi designs ${CITY}`,
      `${category.name} mehendi artist ${CITY}`,
      "mehendi designs with price",
      `mehendi booking ${CITY}`,
    ],
    alternates: { canonical: `/designs/category/${slug}` },
    openGraph: {
      title,
      description,
      url: `/designs/category/${slug}`,
      siteName: SITE_NAME,
      images: firstImg ? [{ url: abs(firstImg), alt: `${category.name} mehendi design` }] : undefined,
    },
  };
}

async function CategoryContent({ params }: Params) {
  const { slug } = await params;
  const data = await loadCategory(slug);
  if (!data) notFound();
  const { category, designs, minPrice, categories } = data;

  const faqs = [
    {
      q: `How much does ${category.name.toLowerCase()} mehendi cost in ${CITY}?`,
      a: minPrice
        ? `${category.name} mehendi designs on VAISHORA start from ₹${Math.round(minPrice / 100).toLocaleString("en-IN")} depending on hand/feet coverage and number of people. Exact prices are shown before you book.`
        : `Exact ${category.name.toLowerCase()} mehendi prices are calculated upfront based on coverage and people count before you confirm.`,
    },
    ...(designs.length > 1 && minPrice
      ? [
          {
            q: `How many ${category.name.toLowerCase()} mehendi designs can I book in ${CITY}?`,
            a: `${designs.length} ${category.name.toLowerCase()} designs are bookable on ${SITE_NAME}, priced from ${rupees(minPrice)} to ${rupees(Math.max(...designs.map((d) => d.base_price_paise)))} (starting price per design). An artist comes to your home anywhere they serve in ${CITY}.`,
          },
        ]
      : []),
    {
      q: `Can I preview ${category.name.toLowerCase()} designs before booking?`,
      a: `Yes — every VAISHORA design includes photos and interactive 3D hand previews so you can check placement on palm, back of hand, or feet before booking an artist at home in ${CITY}.`,
    },
  ];

  return (
    <div className="container-v py-8 md:py-14 space-y-10">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: `${category.name} mehendi designs in ${CITY}`,
            url: abs(`/designs/category/${slug}`),
            description: category.description || `${category.name} mehendi designs by ${CITY} artists.`,
            isPartOf: { "@id": abs("/#website") },
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: designs.length,
              itemListElement: designs.map((d, i) => ({ "@type": "ListItem", position: i + 1, url: abs(`/designs/${d.slug}`), name: d.name })),
            },
          },
          faqSchema(faqs),
        ]}
      />

      <div>
        <Breadcrumbs crumbs={[{ name: "Designs", path: "/designs" }, { name: category.name, path: `/designs/category/${slug}` }]} />
        <h1 className="mt-2 text-[2.3rem] md:text-5xl">{category.name} mehendi designs in {CITY}</h1>
        {category.description && <p className="mt-3 max-w-2xl text-muted leading-relaxed">{category.description}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          {categories.map((c) => (
            <Link
              key={c.slug}
              href={`/designs/category/${c.slug}`}
              className={`btn btn-sm ${c.slug === slug ? "btn-primary" : "btn-secondary"}`}
            >
              {c.name}
            </Link>
          ))}
        </div>
      </div>

      {designs.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {designs.map((d) => (
            <DesignCard key={d.slug} design={d} />
          ))}
        </div>
      ) : (
        <div className="card p-6 text-sm text-muted">
          New {category.name.toLowerCase()} designs are being added. <Link href="/designs" className="link">Browse all designs</Link>.
        </div>
      )}

      <section className="card p-6 space-y-4">
        <h2 className="text-2xl text-plum">Frequently asked questions — {category.name}</h2>
        <dl className="space-y-4">
          {faqs.map((f) => (
            <div key={f.q}>
              <dt className="font-semibold text-plum-ink">{f.q}</dt>
              <dd className="mt-1 text-sm text-muted leading-relaxed">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

export default function CategoryPage({ params }: Params) {
  return (
    <Suspense fallback={<AdaptiveSkeleton variant="catalog" />}>
      <CategoryContent params={params} />
    </Suspense>
  );
}
