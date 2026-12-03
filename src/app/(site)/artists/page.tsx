import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { cachedArtists, cachedCategories } from "@/server/cached";
import { ArtistDirectory } from "@/components/artists/ArtistDirectory";

export const metadata: Metadata = {
  title: "Mehndi artists in Hyderabad — verified, book at home",
  description: "Meet verified mehndi artists across Hyderabad. See their designs and portfolios, check live availability in your area and book at home.",
  alternates: { canonical: "/artists" },
  openGraph: { title: "Mehndi artists in Hyderabad", url: "/artists" },
};

async function List() {
  const [artists, categories] = await Promise.all([cachedArtists(), cachedCategories()]);
  return <ArtistDirectory artists={artists} categories={categories.map((c) => c.name)} />;
}

export default function ArtistsPage() {
  return (
    <div className="container-v py-6 md:py-12">
      <h1 className="text-[2.5rem] md:text-6xl">Artists</h1>
      <p className="mt-2 max-w-2xl text-muted">Independent mehndi professionals reviewed by our team. Ratings appear only from completed VAISHORA bookings.</p>
      <Suspense fallback={<div className="mt-8 h-96 rounded bg-blush/50" />}>
        <List />
      </Suspense>
      <p className="mt-10 text-sm">
        Are you a mehndi artist? <Link href="/become-an-artist" className="link">Apply to join VAISHORA</Link>
      </p>
    </div>
  );
}
