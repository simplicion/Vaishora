"use client";

import { useState, useTransition } from "react";
import type { HeroSlide } from "@/server/hero-slides";
import {
  createHeroSlideAction,
  updateHeroSlideAction,
  deleteHeroSlideAction,
  toggleHeroSlideAction,
  reorderHeroSlideAction,
  transcodeHeroSlideAction,
  ActionState,
} from "@/app/admin/hero-actions";

interface Props {
  initialSlides: HeroSlide[];
}

export function HeroCarouselManager({ initialSlides }: Props) {
  const [slides, setSlides] = useState<HeroSlide[]>(initialSlides);
  const [editingSlide, setEditingSlide] = useState<HeroSlide | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleToggle = (id: string) => {
    startTransition(async () => {
      const res = await toggleHeroSlideAction(id);
      if (res?.ok) {
        setSlides((prev) => prev.map((s) => (s.id === id ? { ...s, active: !s.active } : s)));
        setStatusMsg({ ok: res.ok });
      } else {
        setStatusMsg({ error: res?.error || "Failed to update slide status" });
      }
    });
  };

  const handleReorder = (id: string, direction: "up" | "down") => {
    startTransition(async () => {
      const res = await reorderHeroSlideAction(id, direction);
      if (res?.ok) {
        setStatusMsg({ ok: res.ok });
        window.location.reload();
      } else {
        setStatusMsg({ error: res?.error || "Failed to reorder" });
      }
    });
  };

  const handleDelete = (id: string) => {
    if (!confirm("Are you sure you want to delete this hero slide?")) return;
    startTransition(async () => {
      const fd = new FormData();
      fd.append("id", id);
      const res = await deleteHeroSlideAction(null, fd);
      if (res?.ok) {
        setSlides((prev) => prev.filter((s) => s.id !== id));
        setStatusMsg({ ok: res.ok });
      } else {
        setStatusMsg({ error: res?.error || "Failed to delete" });
      }
    });
  };

  const handleTranscode = (id: string) => {
    startTransition(async () => {
      setStatusMsg({ ok: "Transcoding video into HLS stream chunks via ffmpeg..." });
      const res = await transcodeHeroSlideAction(id);
      if (res?.ok) {
        setStatusMsg({ ok: res.ok });
        window.location.reload();
      } else {
        setStatusMsg({ error: res?.error || "Transcoding failed" });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-plum font-display">Hero Carousel & Videos</h1>
          <p className="text-sm text-muted mt-1">
            Manage auto-scrolling videos, HLS streams, and images featured in the homepage hero section.
          </p>
        </div>
        <button
          onClick={() => {
            setEditingSlide(null);
            setIsAdding(true);
            setStatusMsg(null);
          }}
          className="btn btn-primary"
        >
          + Add New Slide / Video
        </button>
      </div>

      {statusMsg?.ok && (
        <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-emerald-300 bg-emerald-50 p-3.5 text-sm text-emerald-900">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>{statusMsg.ok}</span>
        </div>
      )}
      {statusMsg?.error && (
        <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-rose-300 bg-rose-50 p-3.5 text-sm text-rose-900">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
          <span>{statusMsg.error}</span>
        </div>
      )}

      {/* Slide Modal / Drawer for Add or Edit */}
      {(isAdding || editingSlide) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-2xl rounded-[var(--radius-lg)] bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold text-plum font-display">
              {editingSlide ? "Edit Hero Slide / Video" : "Add New Hero Slide / Video"}
            </h2>
            <p className="text-xs text-muted mt-1">
              Configure video streaming, autoplay, sound controls, and visual attributes for the hero banner.
            </p>

            <form
              action={async (fd) => {
                startTransition(async () => {
                  let res: ActionState = null;
                  if (editingSlide) {
                    res = await updateHeroSlideAction(null, fd);
                  } else {
                    res = await createHeroSlideAction(null, fd);
                  }
                  if (res?.ok) {
                    setIsAdding(false);
                    setEditingSlide(null);
                    setStatusMsg({ ok: res.ok });
                    window.location.reload();
                  } else {
                    setStatusMsg({ error: res?.error || "Error saving slide" });
                  }
                });
              }}
              className="mt-5 space-y-4 text-sm"
            >
              {editingSlide && <input type="hidden" name="id" value={editingSlide.id} />}

              {/* Media Type */}
              <div>
                <label className="block font-semibold text-plum mb-1">Media Type</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="media_type"
                      value="video"
                      defaultChecked={editingSlide ? editingSlide.media_type === "video" : true}
                    />
                    <span>Video (MP4 / WebM / HLS)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="media_type"
                      value="image"
                      defaultChecked={editingSlide ? editingSlide.media_type === "image" : false}
                    />
                    <span>Image (WebP / JPG / PNG)</span>
                  </label>
                </div>
              </div>

              {/* Media URL */}
              <div>
                <label className="block font-semibold text-plum mb-1">
                  Media URL (Direct video link or image URL)
                </label>
                <input
                  type="url"
                  name="media_url"
                  placeholder="https://.../video.mp4 or https://.../image.webp"
                  defaultValue={editingSlide?.media_url || ""}
                  className="w-full rounded-[var(--radius-sm)] border hairline p-2.5 bg-ivory/50 focus:bg-white"
                />
                <p className="text-xs text-muted mt-1">
                  You can paste a direct MP4, WebM, or high-res image link, or upload directly below.
                </p>
              </div>

              {/* Direct Media Upload */}
              <div className="rounded-[var(--radius-md)] border border-plum/20 bg-plum/5 p-3.5 space-y-2">
                <label className="block font-semibold text-plum">
                  Upload Media File (Video or Image)
                </label>
                <input
                  type="file"
                  name="media_file"
                  accept="video/mp4,video/webm,image/jpeg,image/png,image/webp"
                  className="w-full text-xs text-muted file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-plum file:text-white hover:file:opacity-90"
                />
                <p className="flex items-start gap-1.5 text-xs text-plum-deep/80">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none" className="flex-none text-plum mt-0.5" aria-hidden>
                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                  </svg>
                  <span><strong>Optimized HLS Chunking Pipeline Active:</strong> When you upload a video, it is automatically chunked into 2-second HLS (.m3u8) segments and a crisp poster image is extracted. Users stream lightweight chunks instead of heavy MP4s, eliminating lag and buffering.</span>
                </p>
              </div>

              {/* Poster / Fallback Image (Crucial for Video) */}
              <div className="border-t hairline pt-3">
                <label className="block font-semibold text-plum mb-1">
                  Video Poster Image URL (Recommended for smooth loading)
                </label>
                <input
                  type="url"
                  name="poster_url"
                  placeholder="https://.../thumbnail.jpg"
                  defaultValue={editingSlide?.poster_url || ""}
                  className="w-full rounded-[var(--radius-sm)] border hairline p-2.5 bg-ivory/50"
                />
                <p className="text-xs text-muted mt-1">
                  Displays instantly while the video buffers, ensuring zero blank flashes or layout shifts.
                </p>
              </div>

              {/* HLS Stream URL */}
              <div>
                <label className="block font-semibold text-plum mb-1">
                  HLS Stream Manifest URL (Optional - for video chunking)
                </label>
                <input
                  type="url"
                  name="hls_url"
                  placeholder="https://.../stream.m3u8"
                  defaultValue={editingSlide?.hls_url || ""}
                  className="w-full rounded-[var(--radius-sm)] border hairline p-2.5 bg-ivory/50"
                />
                <p className="text-xs text-muted mt-1">
                  Optional adaptive bitrate streaming (.m3u8) for lightning-fast playback on low bandwidth.
                </p>
              </div>

              {/* Title & Subtitle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t hairline pt-3">
                <div>
                  <label className="block font-semibold text-plum mb-1">Overlay Title (Optional)</label>
                  <input
                    type="text"
                    name="title"
                    placeholder="e.g. Bridal & Celebration Mehendi"
                    defaultValue={editingSlide?.title || ""}
                    className="w-full rounded-[var(--radius-sm)] border hairline p-2.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-plum mb-1">Overlay Subtitle (Optional)</label>
                  <input
                    type="text"
                    name="subtitle"
                    placeholder="e.g. Handcrafted henna artistry"
                    defaultValue={editingSlide?.subtitle || ""}
                    className="w-full rounded-[var(--radius-sm)] border hairline p-2.5"
                  />
                </div>
              </div>

              {/* Optional Call to Action */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-plum mb-1">CTA Button Label</label>
                  <input
                    type="text"
                    name="cta_label"
                    placeholder="e.g. Explore bridal designs"
                    defaultValue={editingSlide?.cta_label || ""}
                    className="w-full rounded-[var(--radius-sm)] border hairline p-2.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-plum mb-1">CTA Button Link</label>
                  <input
                    type="text"
                    name="cta_link"
                    placeholder="e.g. /designs?category=bridal"
                    defaultValue={editingSlide?.cta_link || ""}
                    className="w-full rounded-[var(--radius-sm)] border hairline p-2.5"
                  />
                </div>
              </div>

              {/* Video Playback Configurations */}
              <div className="rounded-[var(--radius-md)] bg-ivory/70 p-3.5 border hairline space-y-2">
                <p className="font-semibold text-plum text-xs uppercase tracking-wider">
                  Playback Configurations
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      name="autoplay"
                      defaultChecked={editingSlide ? editingSlide.autoplay : true}
                    />
                    <span>Autoplay</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      name="loop_video"
                      defaultChecked={editingSlide ? editingSlide.loop_video : true}
                    />
                    <span>Loop</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      name="muted"
                      defaultChecked={editingSlide ? editingSlide.muted : true}
                    />
                    <span>Muted by default</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={editingSlide ? editingSlide.active : true}
                    />
                    <span className="font-semibold text-plum">Active (Live)</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-between border-t hairline pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setIsAdding(false);
                    setEditingSlide(null);
                  }}
                  className="btn btn-ghost"
                >
                  Cancel
                </button>
                <button type="submit" disabled={isPending} className="btn btn-primary px-6">
                  {isPending ? "Saving..." : editingSlide ? "Save Changes" : "Add Slide"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Slides List */}
      <div className="space-y-4">
        {slides.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border hairline bg-white p-12 text-center">
            <p className="text-muted text-base">No carousel slides configured yet.</p>
            <button
              onClick={() => setIsAdding(true)}
              className="btn btn-primary mt-4"
            >
              Add Your First Slide
            </button>
          </div>
        ) : (
          slides.map((slide, index) => (
            <div
              key={slide.id}
              className={`rounded-[var(--radius-md)] border hairline bg-white p-4 shadow-sm transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
                !slide.active ? "opacity-60 bg-gray-50" : ""
              }`}
            >
              {/* Media Preview Thumbnail / Player */}
              <div className="flex items-center gap-4 w-full md:w-auto">
                <div className="relative h-24 w-36 flex-none rounded-[var(--radius-sm)] overflow-hidden bg-plum/10 border hairline">
                  {slide.media_type === "video" ? (
                    <video
                      src={slide.media_url}
                      poster={slide.poster_url || undefined}
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                      onMouseEnter={(e) => (e.target as HTMLVideoElement).play().catch(() => {})}
                      onMouseLeave={(e) => {
                        const v = e.target as HTMLVideoElement;
                        v.pause();
                        v.currentTime = 0;
                      }}
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={slide.media_url}
                      alt={slide.title || "Hero Slide"}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <span className="absolute top-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[0.65rem] font-semibold text-white uppercase tracking-wider">
                    {slide.media_type}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-plum text-base truncate">
                      {slide.title || "Untitled slide"}
                    </h3>
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-semibold ${
                        slide.active
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                          : "bg-gray-100 text-gray-700 border border-gray-300"
                      }`}
                    >
                      {slide.active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  {slide.subtitle && (
                    <p className="text-xs text-muted truncate mt-0.5">{slide.subtitle}</p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted">
                    {slide.media_type === "video" && (
                      <>
                        <span>Autoplay: {slide.autoplay ? "Yes" : "No"}</span>
                        <span>•</span>
                        <span>Muted: {slide.muted ? "Yes" : "No"}</span>
                        <span>•</span>
                        <span>Loop: {slide.loop_video ? "Yes" : "No"}</span>
                      </>
                    )}
                    {slide.media_type === "video" && (
                      <>
                        <span>•</span>
                        {slide.hls_url ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden>
                              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                            </svg>
                            <span>HLS Chunked Stream (Zero Lag)</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleTranscode(slide.id)}
                            className="inline-flex items-center gap-1 text-amber-800 font-semibold bg-amber-50 hover:bg-amber-100 px-2 py-0.5 rounded border border-amber-300 transition-colors"
                            title="Convert video to HLS chunks"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden>
                              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                            </svg>
                            <span>Transcode to HLS Chunks</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Controls & Actions */}
              <div className="flex items-center gap-2 self-end md:self-center w-full md:w-auto justify-end">
                {/* Reorder Buttons */}
                <button
                  type="button"
                  disabled={index === 0 || isPending}
                  onClick={() => handleReorder(slide.id, "up")}
                  className="btn btn-ghost px-2 py-1 text-xs border hairline disabled:opacity-30"
                  title="Move Up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={index === slides.length - 1 || isPending}
                  onClick={() => handleReorder(slide.id, "down")}
                  className="btn btn-ghost px-2 py-1 text-xs border hairline disabled:opacity-30"
                  title="Move Down"
                >
                  ↓
                </button>

                {/* Toggle Active */}
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleToggle(slide.id)}
                  className={`btn px-3 py-1.5 text-xs font-medium border ${
                    slide.active
                      ? "border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100"
                      : "border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
                  }`}
                >
                  {slide.active ? "Pause" : "Activate"}
                </button>

                {/* Edit */}
                <button
                  type="button"
                  onClick={() => {
                    setEditingSlide(slide);
                    setIsAdding(false);
                    setStatusMsg(null);
                  }}
                  className="btn btn-secondary px-3 py-1.5 text-xs font-medium"
                >
                  Edit
                </button>

                {/* Delete */}
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDelete(slide.id)}
                  className="btn btn-ghost px-2 py-1.5 text-xs text-rose-700 hover:bg-rose-50"
                  title="Delete Slide"
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
