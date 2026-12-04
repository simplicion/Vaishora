import "server-only";
import { Queryable } from "./db";
import { BusinessSettings } from "./settings";
import { addDays, istDateString, istToUtc, istWeekday } from "@/lib/time";
import { ACTIVE_HOLD_STATUSES } from "@/lib/booking-status";

// Availability is computed from real data only: active artists, their weekly hours,
// service areas, specialties and existing bookings (with buffers).
// A slot is offered only if at least one eligible artist is genuinely free.

const SKILL_RANK = { standard: 0, senior: 1, bridal_specialist: 2 } as const;
type Skill = keyof typeof SKILL_RANK;

/** Every booking reserves a fixed 60-minute artist appointment window regardless of design duration. */
export const FIXED_BOOKING_SLOT_MINUTES = 60;

export interface SlotQuery {
  date: string; // IST YYYY-MM-DD
  durationMinutes: number;
  localityId: number;
  categorySlug: string;
  eligibility: Skill;
  /** Set for an artist's own design: only that artist can take it (their hours, areas and daily cap). */
  artistId?: string | null;
}

export interface Slot {
  start_minute: number;
  starts_at: string;
  ends_at: string;
  available: boolean;
  reason?: "past" | "booked" | "no_artist" | "same_artist";
}

interface Candidate {
  id: string;
  windows: Array<{ start: number; end: number }>;
  maxPerDay: number | null;
  dayCount: number;
}

export interface BusyInterval {
  artist_id: string;
  lo: Date;
  hi: Date;
}

/** Expire unpaid holds whose payment window has closed, releasing their slots. */
export async function expireStaleHolds(q: Queryable) {
  // One round trip instead of 2–3 per expired hold (this runs on dashboard, slot and booking page
  // loads). Data-modifying CTEs all see the same snapshot, so the "rest of the group still pending"
  // check excludes the rows being expired in this statement explicitly.
  const [r] = await q.query<{ n: number }>(
    `WITH expired AS (
       UPDATE bookings SET status = 'expired', updated_at = now()
       WHERE status = 'pending_payment' AND hold_expires_at < now()
       RETURNING id, group_id
     ),
     history AS (
       INSERT INTO booking_status_history(booking_id, from_status, to_status, actor_type, note)
       SELECT id, 'pending_payment', 'expired', 'system', 'Payment window closed' FROM expired
     ),
     booking_payments AS (
       UPDATE payments SET status = 'failed', failure_reason = 'expired', updated_at = now()
       WHERE booking_id IN (SELECT id FROM expired) AND status IN ('created', 'attempted')
     ),
     group_payments AS (
       UPDATE payments SET status = 'failed', failure_reason = 'expired', updated_at = now()
       WHERE booking_group_id IN (SELECT DISTINCT group_id FROM expired WHERE group_id IS NOT NULL)
         AND status IN ('created', 'attempted')
         AND NOT EXISTS (
           SELECT 1 FROM bookings b
           WHERE b.group_id = payments.booking_group_id AND b.status = 'pending_payment'
             AND b.id NOT IN (SELECT id FROM expired)
         )
     )
     SELECT count(*)::int AS n FROM expired`,
  );
  return r?.n ?? 0;
}

async function candidates(
  q: Queryable,
  s: SlotQuery,
  settings: BusinessSettings,
  extraDayCounts?: Map<string, number>,
): Promise<Candidate[]> {
  const weekday = istWeekday(s.date);
  const own = !!s.artistId;
  // Platform designs: any active artist offering the category in the area. An artist's own design:
  // that artist only (the category is theirs by definition).
  const rows = await q.query<{ id: string; start_minute: number; end_minute: number; skill_level: Skill; max_per_day: number | null; day_count: number }>(
    `SELECT a.id, av.start_minute, av.end_minute, a.skill_level, a.max_bookings_per_day AS max_per_day,
            (SELECT count(*)::int FROM bookings b WHERE b.artist_id = a.id AND b.status = ANY($6::text[])
               AND ((b.starts_at AT TIME ZONE 'UTC') + interval '330 minutes')::date = $7::date) AS day_count
     FROM artists a
     JOIN artist_availability av ON av.artist_id = a.id AND av.weekday = $1
     WHERE a.status = 'active' AND a.is_published = true AND (NOT a.is_demo OR $4)
       AND (
         EXISTS (SELECT 1 FROM artist_service_areas sa WHERE sa.artist_id = a.id AND sa.locality_id = $2)
         OR NOT EXISTS (SELECT 1 FROM artist_service_areas sa WHERE sa.artist_id = a.id)
         OR ${own ? "true" : "false"}
       )
       AND ${own ? "a.id = $5::uuid AND $3::text IS NOT NULL" : "$5::uuid IS NULL AND (EXISTS (SELECT 1 FROM artist_services sv WHERE sv.artist_id = a.id AND sv.category_slug = $3::text) OR NOT EXISTS (SELECT 1 FROM artist_services sv WHERE sv.artist_id = a.id))"}`,
    [weekday, s.localityId, s.categorySlug, settings.allow_demo_artists, s.artistId ?? null, ACTIVE_HOLD_STATUSES, s.date],
  );
  const map = new Map<string, Candidate>();
  for (const r of rows) {
    if (!own && SKILL_RANK[r.skill_level] < SKILL_RANK[s.eligibility]) continue;
    const totalDayCount = r.day_count + (extraDayCounts?.get(r.id) ?? 0);
    if (r.max_per_day != null && totalDayCount >= r.max_per_day) continue; // fully booked that day
    const c = map.get(r.id) ?? { id: r.id, windows: [], maxPerDay: r.max_per_day, dayCount: totalDayCount };
    c.windows.push({ start: r.start_minute, end: r.end_minute });
    map.set(r.id, c);
  }
  return [...map.values()];
}

async function busyIntervals(q: Queryable, artistIds: string[], from: Date, to: Date): Promise<BusyInterval[]> {
  if (!artistIds.length) return [];
  const rows = await q.query<{ artist_id: string; lo: string; hi: string }>(
    `SELECT artist_id, lower(block) AS lo, upper(block) AS hi FROM bookings
     WHERE artist_id = ANY($1::uuid[]) AND status = ANY($2::text[]) AND block && tstzrange($3, $4)`,
    [artistIds, ACTIVE_HOLD_STATUSES, from.toISOString(), to.toISOString()],
  );
  return rows.map((r) => ({ artist_id: r.artist_id, lo: new Date(r.lo), hi: new Date(r.hi) }));
}

export interface DaySlots {
  date: string;
  slots: Slot[];
  /** artist ids free for each start minute (server-side only) */
  free: Map<number, string[]>;
  /** day booking counts and max caps per candidate artist (server-side only) */
  limits: Map<string, { dayCount: number; maxPerDay: number | null }>;
}

export async function computeDaySlots(
  q: Queryable,
  s: SlotQuery,
  settings: BusinessSettings,
  now = new Date(),
  overrides?: { extraBusy?: BusyInterval[]; extraDayCounts?: Map<string, number> },
): Promise<DaySlots> {
  const today = istDateString(now);
  const lastDay = addDays(today, settings.booking_window_days);
  const free = new Map<number, string[]>();
  const limits = new Map<string, { dayCount: number; maxPerDay: number | null }>();
  if (s.date < today || s.date > lastDay) return { date: s.date, slots: [], free, limits };

  const cands = await candidates(q, s, settings, overrides?.extraDayCounts);
  for (const c of cands) {
    limits.set(c.id, { dayCount: c.dayCount, maxPerDay: c.maxPerDay });
  }
  const buffer = settings.buffer_minutes * 60_000;
  const dayStart = istToUtc(s.date, 0);
  const dayEnd = istToUtc(s.date, 24 * 60);
  const busy = [
    ...(await busyIntervals(
      q,
      cands.map((c) => c.id),
      new Date(dayStart.getTime() - buffer - 6 * 3600_000),
      new Date(dayEnd.getTime() + buffer + 6 * 3600_000),
    )),
    ...(overrides?.extraBusy ?? []),
  ];
  const earliest = now.getTime() + settings.lead_time_hours * 3600_000;
  const slots: Slot[] = [];

  for (let m = settings.service_start_minute; m + s.durationMinutes <= settings.service_end_minute; m += settings.slot_interval_minutes) {
    const start = istToUtc(s.date, m);
    const end = new Date(start.getTime() + s.durationMinutes * 60_000);
    const blockLo = start.getTime() - buffer;
    const blockHi = end.getTime() + buffer;
    const base = { start_minute: m, starts_at: start.toISOString(), ends_at: end.toISOString() };
    if (start.getTime() < earliest) {
      slots.push({ ...base, available: false, reason: "past" });
      continue;
    }
    const ok: string[] = [];
    let anyWorking = false;
    for (const c of cands) {
      if (!c.windows.some((w) => w.start <= m && w.end >= m + s.durationMinutes)) continue;
      anyWorking = true;
      const clash = busy.some((b) => b.artist_id === c.id && b.lo.getTime() < blockHi && b.hi.getTime() > blockLo);
      if (!clash) ok.push(c.id);
    }
    if (ok.length) {
      free.set(m, ok);
      slots.push({ ...base, available: true });
    } else {
      slots.push({ ...base, available: false, reason: anyWorking ? "booked" : "no_artist" });
    }
  }
  return { date: s.date, slots, free, limits };
}

export interface AssignmentRequestItem {
  key: string;
  date: string;
  blockLoMs: number;
  blockHiMs: number;
  candidates: string[];
  limits: Map<string, { dayCount: number; maxPerDay: number | null }>;
}

/**
 * Finds a valid artist assignment across multiple cart items so no artist receives
 * overlapping bookings (`blockLoMs..blockHiMs`) or exceeds their daily booking limit.
 */
export function assignDistinctArtists(
  items: AssignmentRequestItem[],
  loadByArtistAndDate: Map<string, number> = new Map(),
): Map<string, string> | null {
  const ordered = [...items].sort((a, b) => a.candidates.length - b.candidates.length);
  const chosenBlocks = new Map<string, Array<{ lo: number; hi: number }>>();
  const chosenDayAdds = new Map<string, number>();
  const out = new Map<string, string>();

  function dfs(idx: number): boolean {
    if (idx >= ordered.length) return true;
    const item = ordered[idx];
    const sorted = [...item.candidates].sort((a, b) => {
      const aLoad = (loadByArtistAndDate.get(`${a}|${item.date}`) ?? 0) + (chosenDayAdds.get(`${a}|${item.date}`) ?? 0);
      const bLoad = (loadByArtistAndDate.get(`${b}|${item.date}`) ?? 0) + (chosenDayAdds.get(`${b}|${item.date}`) ?? 0);
      return aLoad - bLoad;
    });
    for (const artistId of sorted) {
      const existing = chosenBlocks.get(artistId) ?? [];
      if (existing.some((b) => b.lo < item.blockHiMs && b.hi > item.blockLoMs)) continue;

      const lim = item.limits.get(artistId);
      const dayKey = `${artistId}|${item.date}`;
      const added = chosenDayAdds.get(dayKey) ?? 0;
      if (lim?.maxPerDay != null && lim.dayCount + added >= lim.maxPerDay) continue;

      existing.push({ lo: item.blockLoMs, hi: item.blockHiMs });
      chosenBlocks.set(artistId, existing);
      chosenDayAdds.set(dayKey, added + 1);
      out.set(item.key, artistId);

      if (dfs(idx + 1)) return true;

      existing.pop();
      chosenDayAdds.set(dayKey, added);
      out.delete(item.key);
    }
    return false;
  }

  return dfs(0) ? out : null;
}

export interface BulkDaySlotsResult {
  date: string;
  sameArtistConflict: boolean;
  sharedSlots: Slot[];
  itemSlots: Record<string, Slot[]>;
}

/**
 * Computes both per-item slots and simultaneous shared slots (verifying distinct artists
 * are free at the same time) for a multi-design cart on a given locality & date.
 */
export async function computeBulkDaySlots(
  q: Queryable,
  items: Array<SlotQuery & { itemId: string }>,
  settings: BusinessSettings,
  now = new Date(),
): Promise<BulkDaySlotsResult> {
  const date = items[0]?.date ?? istDateString(now);
  const days = await Promise.all(items.map((it) => computeDaySlots(q, it, settings, now)));
  const itemSlots: Record<string, Slot[]> = {};
  for (let i = 0; i < items.length; i++) {
    itemSlots[items[i].itemId] = days[i].slots;
  }

  const fixedArtistIds = items.map((it) => it.artistId).filter((x): x is string => !!x);
  const sameArtistConflict = new Set(fixedArtistIds).size < fixedArtistIds.length;
  const maxDuration = Math.max(...items.map((it) => it.durationMinutes), 0);
  const today = istDateString(now);
  const lastDay = addDays(today, settings.booking_window_days);
  const buffer = settings.buffer_minutes * 60_000;
  const earliest = now.getTime() + settings.lead_time_hours * 3600_000;

  const sharedSlots: Slot[] = [];
  if (date >= today && date <= lastDay && items.length > 0) {
    for (let m = settings.service_start_minute; m + maxDuration <= settings.service_end_minute; m += settings.slot_interval_minutes) {
      const start = istToUtc(date, m);
      const endMax = new Date(start.getTime() + maxDuration * 60_000);
      const base = { start_minute: m, starts_at: start.toISOString(), ends_at: endMax.toISOString() };

      if (start.getTime() < earliest) {
        sharedSlots.push({ ...base, available: false, reason: "past" });
        continue;
      }

      if (sameArtistConflict) {
        sharedSlots.push({ ...base, available: false, reason: "same_artist" });
        continue;
      }

      const itemReqs: AssignmentRequestItem[] = [];
      let anyMissing = false;
      let missingReason: "booked" | "no_artist" = "booked";

      for (let i = 0; i < items.length; i++) {
        const freeIds = days[i].free.get(m) ?? [];
        if (!freeIds.length) {
          anyMissing = true;
          const slotMeta = days[i].slots.find((s) => s.start_minute === m);
          if (slotMeta?.reason === "no_artist") missingReason = "no_artist";
          break;
        }
        const itemEnd = new Date(start.getTime() + items[i].durationMinutes * 60_000);
        itemReqs.push({
          key: items[i].itemId,
          date,
          blockLoMs: start.getTime() - buffer,
          blockHiMs: itemEnd.getTime() + buffer,
          candidates: freeIds,
          limits: days[i].limits,
        });
      }

      if (anyMissing) {
        sharedSlots.push({ ...base, available: false, reason: missingReason });
        continue;
      }

      const assigned = assignDistinctArtists(itemReqs);
      if (assigned) {
        sharedSlots.push({ ...base, available: true });
      } else {
        sharedSlots.push({ ...base, available: false, reason: "booked" });
      }
    }
  }

  return { date, sameArtistConflict, sharedSlots, itemSlots };
}
