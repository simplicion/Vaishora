import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { cachedBundleRules, cachedCategories, cachedDesigns, cachedPlacementRates, cachedSettings } from "@/server/cached";
import { abs, BUSINESS_ID, CITY, faqSchema, rupees, SITE_NAME, WEBSITE_ID } from "@/server/seo";
import { FULL_PAYMENT_DISCOUNT_PERCENT, PLACEMENT_META, placementLabel } from "@/lib/pricing";
import type { StudioDesign } from "@/components/studio/types";
import { JsonLd } from "@/components/site/JsonLd";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { AdaptiveSkeleton } from "@/components/site/AdaptiveSkeleton";

const PATH = "/mehendi-price-hyderabad";

export const metadata: Metadata = {
  title: `Mehendi price list in ${CITY} — bridal, Arabic & more`,
  description: `Current mehendi prices in ${CITY} by style and placement — front palm, back hand, arms, feet and full bridal packages — from the live ${SITE_NAME} rate card. Itemised before you pay.`,
  alternates: { canonical: PATH },
  openGraph: { title: `Mehendi price list in ${CITY}`, url: PATH, siteName: SITE_NAME },
};

const fmtMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);

async function PriceList() {
  const [rates, categories, bundles, settings, designs] = await Promise.all([
    cachedPlacementRates(),
    cachedCategories(),
    cachedBundleRules(),
    cachedSettings(),
    cachedDesigns(),
  ]);
  const active = rates.filter((r) => r.active);
  const tables = categories
    .map((c) => ({
      category: c,
      rows: active
        .filter((r) => r.category_slug === c.slug)
        .sort((a, b) => (PLACEMENT_META[a.placement_code]?.sort ?? 99) - (PLACEMENT_META[b.placement_code]?.sort ?? 99)),
      bundles: bundles.filter((b) => b.active && b.category_slug === c.slug),
      designCount: (designs as StudioDesign[]).filter((d) => d.status === "active" && d.category_slug === c.slug).length,
    }))
    .filter((t) => t.rows.length > 0);

  const lowest = active.length ? Math.min(...active.map((r) => r.price_paise)) : null;
  const palm = active.filter((r) => r.placement_code === "front_palm").map((r) => r.price_paise);
  const bridalArm = active.filter((r) => r.placement_code === "bridal_full_arm").map((r) => r.price_paise);
  const range = (xs: number[]) => (xs.length ? (Math.min(...xs) === Math.max(...xs) ? rupees(Math.min(...xs)) : `${rupees(Math.min(...xs))}–${rupees(Math.max(...xs))}`) : null);

  const extras = [
    settings.platform_fee_paise > 0 ? `a platform fee of ${rupees(settings.platform_fee_paise)}` : null,
    settings.gst_enabled ? `GST at ${settings.gst_rate_bp / 100}%` : null,
  ].filter(Boolean);

  const faqs = [
    ...(lowest
      ? [
          {
            q: `What is the mehendi price in ${CITY}?`,
            a: `On ${SITE_NAME}, at-home mehendi in ${CITY} starts from ${rupees(lowest)}.${range(palm) ? ` One front palm costs ${range(palm)} depending on the style.` : ""}${range(bridalArm) ? ` Full bridal arms (both hands, front and back) cost ${range(bridalArm)}.` : ""} The total depends on style, placement, number of hands and number of people, and is itemised before you pay.`,
          },
        ]
      : []),
    ...(range(bridalArm)
      ? [{ q: `How much is bridal mehendi in ${CITY}?`, a: `Bridal full-arm mehendi (both hands, front and back) is ${range(bridalArm)} on ${SITE_NAME}; bridal feet and half-leg coverage are priced separately in the bridal table on this page.` }]
      : []),
    {
      q: "Do I pay the full amount upfront?",
      a: `No. You can pay a ${settings.advance_percent}% advance online to confirm and pay the rest to the artist after the mehendi, or pay 100% online for an instant ${FULL_PAYMENT_DISCOUNT_PERCENT}% discount.`,
    },
    {
      q: "Is travel to my home included?",
      a: `Artists travel to your home or venue in the ${CITY} areas they serve. Any charges that apply are shown in the itemised summary before payment${extras.length ? `, including ${extras.join(" and ")}` : ""}.`,
    },
  ];

  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            "@id": abs(`${PATH}#page`),
            name: `Mehendi price list in ${CITY}`,
            url: abs(PATH),
            isPartOf: { "@id": abs(WEBSITE_ID) },
            about: { "@id": abs(BUSINESS_ID) },
            mainEntity: {
              "@type": "OfferCatalog",
              name: `${SITE_NAME} mehendi rate card, ${CITY}`,
              itemListElement: tables.map((t) => ({
                "@type": "OfferCatalog",
                name: `${t.category.name} mehendi`,
                itemListElement: t.rows.map((r) => ({
                  "@type": "Offer",
                  priceCurrency: "INR",
                  price: (r.price_paise / 100).toFixed(0),
                  itemOffered: { "@type": "Service", name: `${t.category.name} mehendi — ${placementLabel(r.placement_code)}`, provider: { "@id": abs(BUSINESS_ID) } },
                  areaServed: { "@type": "City", name: CITY },
                })),
              })),
            },
          },
          faqSchema(faqs),
        ]}
      />

      <header className="max-w-3xl">
        <h1 className="text-[2.4rem] md:text-6xl">Mehendi price list in {CITY}</h1>
        {lowest ? (
          <p className="mt-3 text-muted leading-relaxed">
            At-home mehendi in {CITY} on {SITE_NAME} starts from <strong className="text-plum">{rupees(lowest)}</strong>.
            {range(palm) && <> One front palm costs {range(palm)}.</>}
            {range(bridalArm) && <> Full bridal arms cost {range(bridalArm)}.</>} These are the live rates artists are booked at: you see the same itemised total
            before paying.
          </p>
        ) : (
          <p className="mt-3 text-muted">Prices are shown on every design and itemised before you pay.</p>
        )}
      </header>

      <div className="mt-10 space-y-10">
        {tables.map((t) => (
          <section key={t.category.slug} aria-labelledby={`price-${t.category.slug}`} className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id={`price-${t.category.slug}`} className="text-3xl">
                {t.category.name} mehendi prices
              </h2>
              {t.designCount > 0 && (
                <Link href={`/designs/category/${t.category.slug}`} className="link text-sm">
                  See {t.designCount} {t.category.name.toLowerCase()} {t.designCount === 1 ? "design" : "designs"}
                </Link>
              )}
            </div>
            {t.category.description && <p className="max-w-2xl text-sm text-muted">{t.category.description}</p>}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[340px] text-left text-sm">
                <thead className="text-muted">
                  <tr className="border-b hairline">
                    <th scope="col" className="py-2 pr-4 font-medium">Placement</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Price</th>
                    <th scope="col" className="py-2 font-medium">Approx. time</th>
                  </tr>
                </thead>
                <tbody>
                  {t.rows.map((r) => (
                    <tr key={r.placement_code} className="border-b hairline">
                      <th scope="row" className="py-2 pr-4 font-medium text-plum-ink">
                        {placementLabel(r.placement_code)}
                      </th>
                      <td className="py-2 pr-4 font-semibold text-plum">
                        {rupees(r.price_paise)}
                        <span className="ml-1 text-xs font-normal text-muted">{r.unit_mode === "per_side" ? "per hand/foot" : "package"}</span>
                      </td>
                      <td className="py-2">{r.duration_minutes ? fmtMinutes(r.duration_minutes) : "—"}</td>
                    </tr>
                  ))}
                  {t.bundles.map((b) => (
                    <tr key={b.id} className="border-b hairline">
                      <th scope="row" className="py-2 pr-4 font-medium text-plum-ink">
                        {b.label} <span className="text-xs font-normal text-muted">(combo)</span>
                      </th>
                      <td className="py-2 pr-4 font-semibold text-plum">{rupees(b.bundle_price_paise)}</td>
                      <td className="py-2">{b.duration_minutes ? fmtMinutes(b.duration_minutes) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>

      <section className="mt-12 card p-6 space-y-4" aria-labelledby="price-faq">
        <h2 id="price-faq" className="text-2xl text-plum">Mehendi price questions</h2>
        <dl className="space-y-4">
          {faqs.map((f) => (
            <div key={f.q}>
              <dt className="font-semibold text-plum-ink">{f.q}</dt>
              <dd className="mt-1 text-sm text-muted leading-relaxed">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="mt-8 text-sm text-muted">
        Prices for {CITY}, in Indian rupees, per person.{extras.length ? ` At checkout the summary also shows ${extras.join(" and ")}.` : ""} Individual designs may
        start higher for intricate work — each design page shows its own starting price.{" "}
        <Link href="/designs" className="link">Browse designs</Link> · <Link href="/guides/bridal-mehendi-hyderabad" className="link">Bridal mehendi guide</Link>
      </p>
    </>
  );
}

export default function MehendiPricePage() {
  return (
    <div className="container-v max-w-4xl py-8 md:py-14">
      <Breadcrumbs className="mb-4" crumbs={[{ name: "Mehendi prices", path: PATH }]} />
      <Suspense fallback={<AdaptiveSkeleton variant="catalog" />}>
        <PriceList />
      </Suspense>
    </div>
  );
}
