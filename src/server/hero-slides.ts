import "server-only";
import { getDb, Queryable } from "./db";

export interface HeroSlide {
  id: string;
  title: string | null;
  subtitle: string | null;
  media_type: "image" | "video";
  media_url: string;
  poster_url: string | null;
  hls_url: string | null;
  cta_label: string | null;
  cta_link: string | null;
  sort: number;
  active: boolean;
  autoplay: boolean;
  loop_video: boolean;
  muted: boolean;
  created_at: string;
  updated_at: string;
}

export async function listActiveHeroSlides(q?: Queryable): Promise<HeroSlide[]> {
  const db = q ?? (await getDb());
  return db.query<HeroSlide>(
    `SELECT id, title, subtitle, media_type, media_url, poster_url, hls_url, cta_label, cta_link,
            sort, active, autoplay, loop_video, muted, created_at, updated_at
     FROM hero_slides
     WHERE active = true
     ORDER BY sort ASC, created_at ASC`,
  );
}

export async function listAllHeroSlides(q?: Queryable): Promise<HeroSlide[]> {
  const db = q ?? (await getDb());
  return db.query<HeroSlide>(
    `SELECT id, title, subtitle, media_type, media_url, poster_url, hls_url, cta_label, cta_link,
            sort, active, autoplay, loop_video, muted, created_at, updated_at
     FROM hero_slides
     ORDER BY sort ASC, created_at ASC`,
  );
}

export async function getHeroSlide(id: string, q?: Queryable): Promise<HeroSlide | null> {
  const db = q ?? (await getDb());
  const rows = await db.query<HeroSlide>(
    `SELECT id, title, subtitle, media_type, media_url, poster_url, hls_url, cta_label, cta_link,
            sort, active, autoplay, loop_video, muted, created_at, updated_at
     FROM hero_slides WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}
