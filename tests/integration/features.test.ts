import { describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import { DEFAULT_FEATURES, getFeatures, setFeature } from "@/server/features";

describe("feature flags", () => {
  it("merges legacy feature_flags rows with defaults including artist_3d_preview", async () => {
    const db = await getDb();
    await db.query(
      `INSERT INTO settings(key, value, updated_at) VALUES ('feature_flags', $1::jsonb, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [JSON.stringify({ realistic3d: false, show_3d_preview: false })],
    );

    const flags = await getFeatures(db);
    expect(flags).toEqual({
      ...DEFAULT_FEATURES,
      realistic3d: false,
      show_3d_preview: false,
      artist_3d_preview: true,
    });
  });

  it("toggles artist_3d_preview without overwriting other feature flags", async () => {
    const db = await getDb();
    await setFeature(db, "show_3d_preview", true);
    await setFeature(db, "realistic3d", false);

    const hidden = await setFeature(db, "artist_3d_preview", false);
    expect(hidden).toEqual({
      realistic3d: false,
      show_3d_preview: true,
      artist_3d_preview: false,
    });
    expect(await getFeatures(db)).toEqual(hidden);

    const shown = await setFeature(db, "artist_3d_preview", true);
    expect(shown.artist_3d_preview).toBe(true);
    expect(shown.show_3d_preview).toBe(true);
    expect(await getFeatures(db)).toEqual(shown);
  });
});
