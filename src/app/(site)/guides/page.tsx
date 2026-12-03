import Link from "next/link";
import type { Metadata } from "next";
import { GUIDES } from "@/lib/guides";
import { abs, CITY, SITE_NAME, WEBSITE_ID } from "@/server/seo";
import { JsonLd } from "@/components/site/JsonLd";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";

export const metadata: Metadata = {
  title: `Mehendi guides — bridal planning, aftercare & styles`,
  description: `Practical mehendi guides from ${SITE_NAME}: planning bridal mehendi in ${CITY}, making the stain dark, Arabic vs Indian styles, choosing an artist and festival mehendi.`,
  alternates: { canonical: "/guides" },
  openGraph: { title: "Mehendi guides", url: "/guides", siteName: SITE_NAME },
};

export default function GuidesPage() {
  return (
    <div className="container-v max-w-4xl py-8 md:py-14">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Mehendi guides",
          url: abs("/guides"),
          isPartOf: { "@id": abs(WEBSITE_ID) },
          mainEntity: {
            "@type": "ItemList",
            itemListElement: GUIDES.map((g, i) => ({ "@type": "ListItem", position: i + 1, url: abs(`/guides/${g.slug}`), name: g.title })),
          },
        }}
      />
      <Breadcrumbs className="mb-4" crumbs={[{ name: "Guides", path: "/guides" }]} />
      <h1 className="text-[2.4rem] md:text-6xl">Mehendi guides</h1>
      <p className="mt-3 max-w-2xl text-muted">Straight answers to the questions people ask before booking mehendi in {CITY}.</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {GUIDES.map((g) => (
          <li key={g.slug} className="card p-5">
            <h2 className="text-2xl leading-snug">
              <Link href={`/guides/${g.slug}`} className="hover:underline">
                {g.title}
              </Link>
            </h2>
            <p className="mt-2 text-sm text-muted">{g.description}</p>
          </li>
        ))}
      </ul>
      <p className="mt-10 text-sm text-muted">
        Looking for prices? See the <Link href="/mehendi-price-hyderabad" className="link">{CITY} mehendi price list</Link>.
      </p>
    </div>
  );
}
