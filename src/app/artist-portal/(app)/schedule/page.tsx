import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireArtist } from "@/server/artist-auth";
import { getDb } from "@/server/db";
import { getSchedule } from "@/server/artist-portal";
import { ScheduleEditor } from "@/components/artist/ScheduleEditor";
import { TimeOffManager } from "@/components/artist/TimeOffManager";
import { PageHeader } from "@/components/artist/ui";
import { addTimeOffAction, removeTimeOffAction, saveScheduleAction } from "../../actions";
import { addDays, istDateString } from "@/lib/time";
import { AdaptiveSkeleton } from "@/components/artist/AdaptiveSkeleton";

export const metadata: Metadata = { title: "Working hours" };

async function Schedule() {
  await connection();
  const a = await requireArtist();
  const { days, timeOff } = await getSchedule(await getDb(), a.id);
  const today = istDateString();
  const maxDate = addDays(today, 365);
  return (
    <>
      <PageHeader
        title="Working hours"
        back={{ href: "/artist-portal/profile", label: "Profile" }}
        subtitle="Customers are offered slots only inside these hours, sized to each design’s duration, with travel time kept free between bookings."
      />
      <ScheduleEditor initial={days} action={saveScheduleAction} />

      <TimeOffManager
        timeOff={timeOff}
        today={today}
        maxDate={maxDate}
        addAction={addTimeOffAction}
        removeAction={removeTimeOffAction}
      />
    </>
  );
}

export default function SchedulePage() {
  return (
    <Suspense fallback={<AdaptiveSkeleton />}>
      <Schedule />
    </Suspense>
  );
}
