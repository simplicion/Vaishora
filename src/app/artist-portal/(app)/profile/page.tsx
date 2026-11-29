import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireArtist } from "@/server/artist-auth";
import { getDb } from "@/server/db";
import { getArtistProfile } from "@/server/artist-portal";
import { cachedCategories, cachedLocalities, cachedSettings } from "@/server/cached";
import { Badge, PageHeader } from "@/components/artist/ui";
import { initials } from "@/components/artists/ArtistCard";
import { ProfileSectionsManager } from "@/components/artist/ProfileSectionsManager";
import { ProfilePublishCard } from "@/components/artist/ProfilePublishCard";
import { addPortfolioAction, artistSignOutAction, removePortfolioAction, saveAreasAction, saveProfileAction } from "../../actions";
import { formatPhone } from "@/lib/format";
import { AdaptiveSkeleton } from "@/components/artist/AdaptiveSkeleton";

export const metadata: Metadata = { title: "Profile" };

const STATUS = { pending: ["Pending verification", "warning"], active: ["Verified artist", "success"], suspended: ["Paused", "danger"], rejected: ["Not approved", "danger"] } as const;

async function Profile() {
  await connection();
  const a = await requireArtist();
  const db = await getDb();
  const [p, categories, localities, settings, tickets] = await Promise.all([
    getArtistProfile(db, a.id),
    cachedCategories(),
    cachedLocalities(),
    cachedSettings(),
    db.query<{ n: number }>(`SELECT count(*)::int AS n FROM support_tickets WHERE artist_id = $1 AND status = 'awaiting_reply'`, [a.id]),
  ]);
  if (!p) return null;
  const zones = [...new Set(localities.map((l) => l.zone))];
  const [statusLabel, statusTone] = STATUS[p.status];
  const phone = settings.support.phone;
  return (
    <>
      <PageHeader title="Profile" subtitle="This is what customers see on your VAISHORA profile." />

      <div className="card flex items-center gap-4 p-4">
        {p.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.photo_url} alt="" className="h-16 w-16 flex-none rounded-full object-cover" />
        ) : (
          <span className="grid h-16 w-16 flex-none place-items-center rounded-full bg-plum font-display text-2xl text-ivory" aria-hidden>
            {initials(p.name)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-2xl text-plum">{p.name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Badge tone={statusTone}>{statusLabel}</Badge>
            {p.status === "active" && p.is_published && (
              <Link href={`/artists/${p.slug}`} target="_blank" className="link text-sm">
                View public profile
              </Link>
            )}
          </div>
        </div>
      </div>

      <ProfilePublishCard status={p.status} isPublished={p.is_published} slug={p.slug} />

      <nav className="mt-4 grid grid-cols-3 gap-2" aria-label="More">
        {[
          ["/artist-portal/schedule", "Working hours"],
          ["/artist-portal/payouts", "Payouts & bank"],
          ["/artist-portal/support", tickets[0].n ? `Support (${tickets[0].n})` : "Support"],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="card flex min-h-14 items-center justify-center px-2 text-center text-sm font-semibold text-plum hover:bg-blush/50">
            {label}
          </Link>
        ))}
      </nav>

      <ProfileSectionsManager
        profile={p}
        categories={categories}
        localities={localities}
        saveProfileAction={saveProfileAction}
        saveAreasAction={saveAreasAction}
        addPortfolioAction={addPortfolioAction}
        removePortfolioAction={removePortfolioAction}
      />

      <section className="mt-8 card p-4 sm:p-5">
        <h2 className="text-xl">Account</h2>
        <dl className="mt-2 grid gap-1 text-sm">
          <div className="flex gap-2">
            <dt className="w-28 text-muted">Sign-in email</dt>
            <dd className="[overflow-wrap:anywhere]">{p.email}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-28 text-muted">City</dt>
            <dd>{p.city}</dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-muted">To change your sign-in email, raise a support ticket{phone ? ` or call ${formatPhone(phone)}` : ""}.</p>
        <form action={artistSignOutAction} className="mt-4">
          <button className="btn btn-secondary btn-sm">Sign out</button>
        </form>
      </section>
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
