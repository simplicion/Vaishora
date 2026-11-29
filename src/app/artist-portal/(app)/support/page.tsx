import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireArtist } from "@/server/artist-auth";
import { getDb } from "@/server/db";
import { listTickets } from "@/server/support";
import { cachedSettings } from "@/server/cached";
import { PageHeader } from "@/components/artist/ui";
import { SupportTicketManager } from "@/components/artist/SupportTicketManager";
import { createTicketAction } from "../../actions";
import { AdaptiveSkeleton } from "@/components/artist/AdaptiveSkeleton";

export const metadata: Metadata = { title: "Support" };

async function Support() {
  await connection();
  const a = await requireArtist();
  const [tickets, settings] = await Promise.all([listTickets(await getDb(), { artistId: a.id }), cachedSettings()]);
  const phone = settings.support.phone;
  return (
    <>
      <PageHeader
        title="Support"
        back={{ href: "/artist-portal/profile", label: "Profile" }}
        subtitle="Raise a ticket and track it here. Our team replies within one working day."
      />

      <SupportTicketManager
        tickets={tickets}
        phone={phone}
        hours={settings.support.hours}
        artistStatus={a.status}
        action={createTicketAction}
      />
    </>
  );
}

export default function SupportPage() {
  return (
    <Suspense fallback={<AdaptiveSkeleton />}>
      <Support />
    </Suspense>
  );
}
