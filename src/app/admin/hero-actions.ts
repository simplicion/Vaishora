"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { audit, requireRole } from "@/server/auth";
import { getDb } from "@/server/db";
import { putFile, UploadError } from "@/server/storage";
import { processVideoForHls } from "@/server/video-pipeline";
import crypto from "node:crypto";

export type ActionState = { ok?: string; error?: string } | null;

const s = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");
const b = (v: FormDataEntryValue | null) => v === "on" || v === "true" || v === "1";

function fail(e: unknown): ActionState {
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? "Invalid input" };
  if (e instanceof UploadError) return { error: e.message };
  console.error("[admin hero-actions]", e);
  return { error: (e as Error)?.message ?? "Something went wrong" };
}

function refreshHero() {
  updateTag("hero_slides");
  revalidatePath("/");
  revalidatePath("/admin/hero-carousel");
}

export async function createHeroSlideAction(_: ActionState, form: FormData): Promise<ActionState> {
  try {
    const user = await requireRole(["admin", "staff"]);
    let mediaUrl = s(form.get("media_url"));
    let posterUrl = s(form.get("poster_url")) || null;
    let hlsUrl = s(form.get("hls_url")) || null;
    const mediaType = (form.get("media_type") as string) === "video" ? "video" : "image";
    let chunkCount = 0;

    // Check if poster file was uploaded
    const posterFile = form.get("poster_file") as File | null;
    if (posterFile && posterFile.size > 0) {
      if (posterFile.size > 8 * 1024 * 1024) throw new UploadError("Poster image must be 8 MB or smaller.");
      const ext = posterFile.name.split(".").pop()?.toLowerCase() || "jpg";
      const name = `hero/posters/${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
      const buf = Buffer.from(await posterFile.arrayBuffer());
      posterUrl = await putFile(name, buf, posterFile.type || "image/jpeg");
    }

    // Check if a direct file was uploaded
    const mediaFile = form.get("media_file") as File | null;
    if (mediaFile && mediaFile.size > 0) {
      if (mediaFile.size > 50 * 1024 * 1024) throw new UploadError("Uploaded media must be 50 MB or smaller.");
      const buf = Buffer.from(await mediaFile.arrayBuffer());

      if (mediaType === "video") {
        // Run optimized video pipeline: chunks into 2s HLS (.m3u8) + extracts crisp poster frame
        const hlsResult = await processVideoForHls(buf, { existingPosterUrl: posterUrl });
        mediaUrl = hlsResult.mediaUrl;
        if (hlsResult.hlsUrl) {
          hlsUrl = hlsResult.hlsUrl;
          chunkCount = hlsResult.segmentCount;
        }
        if (!posterUrl && hlsResult.posterUrl) {
          posterUrl = hlsResult.posterUrl;
        }
      } else {
        const ext = mediaFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const name = `hero/${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
        mediaUrl = await putFile(name, buf, mediaFile.type || "image/jpeg");
      }
    }

    if (!mediaUrl) return { error: "Please provide a media URL or upload a media file." };

    const title = s(form.get("title")) || null;
    const subtitle = s(form.get("subtitle")) || null;
    const ctaLabel = s(form.get("cta_label")) || null;
    const ctaLink = s(form.get("cta_link")) || null;
    const sort = Number(form.get("sort")) || 0;
    const active = b(form.get("active"));
    const autoplay = b(form.get("autoplay"));
    const loopVideo = b(form.get("loop_video"));
    const muted = b(form.get("muted"));

    const db = await getDb();
    const rows = await db.query<{ id: string }>(
      `INSERT INTO hero_slides (
        title, subtitle, media_type, media_url, poster_url, hls_url, cta_label, cta_link,
        sort, active, autoplay, loop_video, muted, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now(),now())
      RETURNING id`,
      [title, subtitle, mediaType, mediaUrl, posterUrl, hlsUrl, ctaLabel, ctaLink, sort, active, autoplay, loopVideo, muted],
    );

    await audit(user.id, "create_hero_slide", "hero_slide", rows[0]?.id, { title, mediaType, mediaUrl, hlsUrl, chunkCount });
    refreshHero();
    return {
      ok: chunkCount > 0
        ? `Hero video processed into ${chunkCount} HLS stream chunks (zero lag)!`
        : "Hero slide added successfully!",
    };
  } catch (e) {
    return fail(e);
  }
}

export async function updateHeroSlideAction(_: ActionState, form: FormData): Promise<ActionState> {
  try {
    const user = await requireRole(["admin", "staff"]);
    const id = s(form.get("id"));
    if (!id) return { error: "Slide ID is required." };

    let mediaUrl = s(form.get("media_url"));
    let posterUrl = s(form.get("poster_url")) || null;
    let hlsUrl = s(form.get("hls_url")) || null;
    const mediaType = (form.get("media_type") as string) === "video" ? "video" : "image";
    let chunkCount = 0;

    const posterFile = form.get("poster_file") as File | null;
    if (posterFile && posterFile.size > 0) {
      if (posterFile.size > 8 * 1024 * 1024) throw new UploadError("Poster image must be 8 MB or smaller.");
      const ext = posterFile.name.split(".").pop()?.toLowerCase() || "jpg";
      const name = `hero/posters/${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
      const buf = Buffer.from(await posterFile.arrayBuffer());
      posterUrl = await putFile(name, buf, posterFile.type || "image/jpeg");
    }

    const mediaFile = form.get("media_file") as File | null;
    if (mediaFile && mediaFile.size > 0) {
      if (mediaFile.size > 50 * 1024 * 1024) throw new UploadError("Uploaded media must be 50 MB or smaller.");
      const buf = Buffer.from(await mediaFile.arrayBuffer());

      if (mediaType === "video") {
        const hlsResult = await processVideoForHls(buf, { existingPosterUrl: posterUrl, baseId: `hero-${id}` });
        mediaUrl = hlsResult.mediaUrl;
        if (hlsResult.hlsUrl) {
          hlsUrl = hlsResult.hlsUrl;
          chunkCount = hlsResult.segmentCount;
        }
        if (!posterUrl && hlsResult.posterUrl) {
          posterUrl = hlsResult.posterUrl;
        }
      } else {
        const ext = mediaFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const name = `hero/${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
        mediaUrl = await putFile(name, buf, mediaFile.type || "image/jpeg");
      }
    }

    if (!mediaUrl) return { error: "Media URL is required." };

    const title = s(form.get("title")) || null;
    const subtitle = s(form.get("subtitle")) || null;
    const ctaLabel = s(form.get("cta_label")) || null;
    const ctaLink = s(form.get("cta_link")) || null;
    const sort = Number(form.get("sort")) || 0;
    const active = b(form.get("active"));
    const autoplay = b(form.get("autoplay"));
    const loopVideo = b(form.get("loop_video"));
    const muted = b(form.get("muted"));

    const db = await getDb();
    await db.query(
      `UPDATE hero_slides SET
        title = $2, subtitle = $3, media_type = $4, media_url = $5, poster_url = $6, hls_url = $7,
        cta_label = $8, cta_link = $9, sort = $10, active = $11, autoplay = $12, loop_video = $13,
        muted = $14, updated_at = now()
       WHERE id = $1`,
      [id, title, subtitle, mediaType, mediaUrl, posterUrl, hlsUrl, ctaLabel, ctaLink, sort, active, autoplay, loopVideo, muted],
    );

    await audit(user.id, "update_hero_slide", "hero_slide", id, { title, active, sort, hlsUrl, chunkCount });
    refreshHero();
    return {
      ok: chunkCount > 0
        ? `Hero video updated and chunked into ${chunkCount} HLS stream segments!`
        : "Hero slide updated!",
    };
  } catch (e) {
    return fail(e);
  }
}

/** Admin: transcode an existing video slide into HLS chunked stream on demand */
export async function transcodeHeroSlideAction(id: string): Promise<ActionState> {
  try {
    const user = await requireRole(["admin", "staff"]);
    const db = await getDb();
    const rows = await db.query<{ id: string; media_url: string; poster_url: string | null }>(
      `SELECT id, media_url, poster_url FROM hero_slides WHERE id = $1 AND media_type = 'video'`,
      [id]
    );
    if (!rows[0]) return { error: "Video slide not found." };
    const slide = rows[0];

    // Read media buffer (from local file or remote URL)
    let buf: Buffer;
    if (slide.media_url.startsWith("/uploads/")) {
      const fs = await import("node:fs/promises");
      const path = await import("node:path");
      buf = await fs.readFile(path.join(process.cwd(), "public", slide.media_url));
    } else {
      const res = await fetch(slide.media_url);
      if (!res.ok) throw new Error("Could not fetch video from " + slide.media_url);
      buf = Buffer.from(await res.arrayBuffer());
    }

    const result = await processVideoForHls(buf, { existingPosterUrl: slide.poster_url, baseId: `hls-${id}` });
    if (!result.hlsUrl) {
      return { error: "HLS chunking failed (ensure ffmpeg is available on the server)." };
    }

    await db.query(
      `UPDATE hero_slides SET hls_url = $2, poster_url = COALESCE(poster_url, $3), updated_at = now() WHERE id = $1`,
      [id, result.hlsUrl, result.posterUrl]
    );

    await audit(user.id, "transcode_hero_slide", "hero_slide", id, { segments: result.segmentCount });
    refreshHero();
    return { ok: `Transcoded video into ${result.segmentCount} HLS stream chunks (zero lag)!` };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteHeroSlideAction(_: ActionState, form: FormData): Promise<ActionState> {
  try {
    const user = await requireRole(["admin"]);
    const id = s(form.get("id"));
    if (!id) return { error: "Slide ID is required." };

    const db = await getDb();
    await db.query(`DELETE FROM hero_slides WHERE id = $1`, [id]);
    await audit(user.id, "delete_hero_slide", "hero_slide", id);
    refreshHero();
    return { ok: "Hero slide deleted." };
  } catch (e) {
    return fail(e);
  }
}

export async function toggleHeroSlideAction(id: string): Promise<ActionState> {
  try {
    const user = await requireRole(["admin", "staff"]);
    const db = await getDb();
    await db.query(`UPDATE hero_slides SET active = NOT active, updated_at = now() WHERE id = $1`, [id]);
    await audit(user.id, "toggle_hero_slide", "hero_slide", id);
    refreshHero();
    return { ok: "Slide status updated." };
  } catch (e) {
    return fail(e);
  }
}

export async function reorderHeroSlideAction(id: string, direction: "up" | "down"): Promise<ActionState> {
  try {
    const user = await requireRole(["admin", "staff"]);
    const db = await getDb();
    const slides = await db.query<{ id: string; sort: number }>(`SELECT id, sort FROM hero_slides ORDER BY sort ASC, created_at ASC`);
    const idx = slides.findIndex((s) => s.id === id);
    if (idx === -1) return { error: "Slide not found." };
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= slides.length) return { ok: "Already at edge." };

    const current = slides[idx];
    const target = slides[targetIdx];
    const newCurrentSort = target.sort;
    const newTargetSort = current.sort === target.sort ? (direction === "up" ? target.sort + 1 : target.sort - 1) : current.sort;

    await db.query(`UPDATE hero_slides SET sort = $2, updated_at = now() WHERE id = $1`, [current.id, newCurrentSort]);
    await db.query(`UPDATE hero_slides SET sort = $2, updated_at = now() WHERE id = $1`, [target.id, newTargetSort]);

    await audit(user.id, "reorder_hero_slide", "hero_slide", id, { direction });
    refreshHero();
    return { ok: "Reordered successfully." };
  } catch (e) {
    return fail(e);
  }
}
