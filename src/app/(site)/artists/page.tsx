import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { cachedArtists, cachedCategories, cachedLocalities } from "@/server/cached";
import { ArtistDirectory } from "@/components/artists/ArtistDirectory";

export const metadata: Metadata = {
  title: "Mehendi artists in Hyderabad — verified, book at home",
  description: "Meet verified mehendi artists across Hyderabad. See their designs and portfolios, check live availability in your area and book at home.",
  alternates: { canonical: "/artists" },
  openGraph: { title: "Mehendi artists in Hyderabad", url: "/artists" },
};

async function List() {
  const [artists, categories, localities] = await Promise.all([
    cachedArtists(),
    cachedCategories(),
    cachedLocalities(),
  ]);
  return (
    <ArtistDirectory
      artists={artists}
      categories={categories.map((c) => c.name)}
      localities={localities}
    />
  );
}

export default function ArtistsPage() {
  return (
    <div className="container-v py-6 md:py-12">
      <h1 className="text-2xl sm:text-3xl md:text-4xl">Mehendi artists in Hyderabad</h1>
      <Suspense fallback={<div className="mt-8 h-96 rounded bg-blush/50" />}>
        <List />
      </Suspense>
      <p className="mt-10 text-sm text-muted">
        Looking for an artist near you? <Link href="/hyderabad" className="link">Browse Hyderabad localities</Link> · Are you a mehendi artist?{" "}
        <Link href="/become-an-artist" className="link">Apply to join VAISHORA</Link>
      </p>
    </div>
  );
}
