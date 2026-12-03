import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireArtist } from "@/server/artist-auth";
import { getDb } from "@/server/db";
import { getArtistProfile } from "@/server/artist-portal";
import { cachedCategories, cachedLocalities } from "@/server/cached";
import { PageHeader } from "@/components/artist/ui";
import { ProfileSectionsManager } from "@/components/artist/ProfileSectionsManager";
import { addPortfolioAction, artistSignOutAction, removePortfolioAction, saveAreasAction, saveProfileAction } from "../../actions";
import { AdaptiveSkeleton } from "@/components/artist/AdaptiveSkeleton";

export const metadata: Metadata = { title: "Profile" };

async function Profile() {
  await connection();
  const a = await requireArtist();
  const db = await getDb();
  const [p, categories, localities, tickets] = await Promise.all([
    getArtistProfile(db, a.id),
    cachedCategories(),
    cachedLocalities(),
    db.query<{ n: number }>(`SELECT count(*)::int AS n FROM support_tickets WHERE artist_id = $1 AND status = 'awaiting_reply'`, [a.id]),
  ]);
  if (!p) return null;

  const quickNav = (
    <nav className="mt-4 grid grid-cols-3 gap-2" aria-label="More">
      {[
        ["/artist-portal/schedule", "Hours"],
        ["/artist-portal/payouts", "Payouts"],
        ["/artist-portal/support", tickets[0].n ? `Support (${tickets[0].n})` : "Support"],
      ].map(([href, label]) => (
        <Link
          key={href}
          href={href}
          className="card flex min-h-11 items-center justify-center px-2 text-center text-xs font-semibold whitespace-nowrap text-plum hover:bg-blush/50 sm:text-sm"
        >
          {label}
        </Link>
      ))}
    </nav>
  );

  return (
    <>
      <PageHeader title="Profile" />

      <ProfileSectionsManager
        profile={p}
        categories={categories}
        localities={localities}
        quickNav={quickNav}
        saveProfileAction={saveProfileAction}
        saveAreasAction={saveAreasAction}
        addPortfolioAction={addPortfolioAction}
        removePortfolioAction={removePortfolioAction}
      />

      <form action={artistSignOutAction} className="mt-8 md:hidden">
        <button className="btn btn-secondary btn-sm w-full">Sign out</button>
      </form>
    </>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<AdaptiveSkeleton />}>
      <Profile />
    </Suspense>
  );
}
