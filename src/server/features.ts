import "server-only";
import { getDb, Queryable } from "./db";

// Feature flags (settings table, key "feature_flags").
//   realistic3d: show the "Realistic 3D" hand to customers (hero, design pages). While off it is only visible in
//                the admin Realistic 3D page; customers see the 3D model only.
//   show_3d_preview: show the 3D photo / 3D model viewer on design pages for customers. When off, customers only
//                    see real photos and videos.
//   artist_3d_preview: show the "3D preview" tab and maker in the Artist Portal (Add/Edit design). When off, artists
//                      only see Photos & video.
export interface Features {
  realistic3d: boolean;
  show_3d_preview: boolean;
  artist_3d_preview: boolean;
}
export const DEFAULT_FEATURES: Features = { realistic3d: false, show_3d_preview: true, artist_3d_preview: true };

export async function getFeatures(q?: Queryable): Promise<Features> {
  const db = q ?? (await getDb());
  const rows = await db.query<{ value: Partial<Features> }>(`SELECT value FROM settings WHERE key = 'feature_flags'`);
  return { ...DEFAULT_FEATURES, ...(rows[0]?.value ?? {}) };
}

export async function setFeature(q: Queryable, name: keyof Features, on: boolean) {
  const next = { ...(await getFeatures(q)), [name]: on };
  await q.query(
    `INSERT INTO settings(key, value, updated_at) VALUES ('feature_flags', $1::jsonb, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [JSON.stringify(next)],
  );
  return next;
}
