import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { cachedArtists, cachedLocalities } from "@/server/cached";
import { abs, BUSINESS_ID, CITY, isPublicArtist, localitySlug, SITE_NAME } from "@/server/seo";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { JsonLd } from "@/components/site/JsonLd";
import { AdaptiveSkeleton } from "@/components/site/AdaptiveSkeleton";

export const metadata: Metadata = {
  title: `Mehendi artists across ${CITY} — book at home by locality`,
  description: `Find and book verified mehendi artists at home across ${CITY} — Jubilee Hills, Banjara Hills, Gachibowli, Kondapur, Madhapur, Kukatpally and more.`,
  keywords: [
    "mehendi artist Hyderabad",
    "bridal mehendi Hyderabad",
    "home mehendi service Hyderabad",
    "mehendi artist Jubilee Hills",
    "mehendi artist Banjara Hills",
    "mehendi artist Gachibowli",
    "mehendi artist Kondapur",
  ],
  alternates: { canonical: "/hyderabad" },
  openGraph: {
    title: `Mehendi artists across ${CITY}`,
    description: `Browse verified at-home mehendi artists by locality in ${CITY}.`,
    url: "/hyderabad",
    siteName: SITE_NAME,
  },
};

async function Directory() {
  const [localities, artists] = await Promise.all([cachedLocalities(), cachedArtists()]);
  const publicArtists = artists.filter(isPublicArtist);
  const served = localities.filter((l) => publicArtists.some((a) => a.localities.includes(l.name)));

  const byZone = new Map<string, typeof localities>();
  for (const l of localities) {
    const z = l.zone?.trim() || CITY;
    const list = byZone.get(z) ?? [];
    list.push(l);
    byZone.set(z, list);
  }

  return (
    <div className="container-v py-8 md:py-14 space-y-10">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Service",
            name: `At-home mehendi artist booking in ${CITY}`,
            provider: { "@id": abs(BUSINESS_ID) },
            areaServed: (served.length ? served : localities).map((l) => ({ "@type": "Place", name: `${l.name}, ${CITY}` })),
          },
        ]}
      />

      <Breadcrumbs crumbs={[{ name: `${CITY} areas`, path: "/hyderabad" }]} />
      <header className="max-w-3xl">
        <p className="eyebrow">At-home mehendi across {CITY}</p>
        <h1 className="mt-2 text-[2.4rem] md:text-6xl">Mehendi artists in {CITY} by locality</h1>
        <p className="mt-3 text-muted leading-relaxed">
          Choose your neighbourhood in {CITY} to see verified mehendi artists who travel to your home for bridal, Arabic, mandala and festive mehendi.
          {served.length > 0 && ` Artists currently list ${served.length} of ${localities.length} areas.`}
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        {[...byZone.entries()].map(([zone, items]) => (
          <section key={zone} className="card p-5 space-y-3">
            <h2 className="font-display text-2xl text-plum">{zone}</h2>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {items.map((l) => {
                const count = publicArtists.filter((a) => a.localities.includes(l.name)).length;
                return (
                  <li key={l.id}>
                    <Link
                      href={`/hyderabad/${localitySlug(l.name)}`}
                      className="flex items-center justify-between rounded-[var(--radius-sm)] border hairline px-3 py-2 text-sm hover:border-plum hover:bg-blush/40"
                    >
                      <span className="font-medium text-plum-ink">{l.name}</span>
                      <span className="text-xs text-muted">{count > 0 ? `${count} ${count === 1 ? "artist" : "artists"}` : "Explore"}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

export default function HyderabadAreasPage() {
  return (
    <Suspense fallback={<AdaptiveSkeleton variant="artists" />}>
      <Directory />
    </Suspense>
  );
}
