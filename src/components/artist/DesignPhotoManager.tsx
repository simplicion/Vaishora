"use client";

import { useEffect, useRef, useState, useId } from "react";

const MAX_EDGE = 1800;
const QUALITY = 0.85;

/** Downscales a photo to ≤1800px JPEG in the browser so uploads stay small and fast. */
async function compress(file: File): Promise<File> {
  if (
    !/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) &&
    !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)
  )
    return file;
  try {
    const bmp = await createImageBitmap(file, {
      imageOrientation: "from-image",
    } as ImageBitmapOptions);
    const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 900_000 && file.type !== "image/heic") return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) =>
      canvas.toBlob(r, "image/jpeg", QUALITY)
    );
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } catch {
    return file;
  }
}

export type DesignPhotoItem =
  | { id: string; type: "existing"; url: string }
  | { id: string; type: "new"; file: File; previewUrl: string };

interface DesignPhotoManagerProps {
  initialPhotos?: Array<{ id: string; url: string }>;
  max?: number;
  label?: string;
  hint?: string;
}

export function DesignPhotoManager({
  initialPhotos = [],
  max = 8,
  label = "Design photos",
  hint = "The first photo is your cover image shown on cards. Drag photos or click “Make Cover” to set the cover shot.",
}: DesignPhotoManagerProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<DesignPhotoItem[]>(() =>
    initialPhotos.map((p) => ({
      id: p.id || p.url,
      type: "existing",
      url: p.url,
    }))
  );

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isDropZoneOver, setIsDropZoneOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Revoke object URLs when removed or on unmount
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => {
    return () => {
      itemsRef.current.forEach((item) => {
        if (item.type === "new") {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
  }, []);

  // Sync state to native HTML inputs so Form submit carries files and order
  useEffect(() => {
    const newItems = items.filter(
      (it): it is Extract<DesignPhotoItem, { type: "new" }> => it.type === "new"
    );

    try {
      const dtPhotos = new DataTransfer();
      for (const it of newItems) {
        dtPhotos.items.add(it.file);
      }
      if (fileInputRef.current) {
        fileInputRef.current.files = dtPhotos.files;
      }

      // If the first photo is a new file, also set it as cover for backward compatibility
      if (coverInputRef.current) {
        const dtCover = new DataTransfer();
        if (items[0]?.type === "new") {
          dtCover.items.add(items[0].file);
        }
        coverInputRef.current.files = dtCover.files;
      }
    } catch {
      // In older environments without DataTransfer support
    }
  }, [items]);

  async function handleFiles(fileList: FileList | File[]) {
    setError("");
    const availableSlots = max - items.length;
    if (availableSlots <= 0) {
      setError(`You have already added the maximum of ${max} photos.`);
      return;
    }

    const selected = Array.from(fileList);
    if (selected.length > availableSlots) {
      setError(
        `Only ${availableSlots} more photo${availableSlots > 1 ? "s" : ""} could be added (max ${max}).`
      );
    }

    const toProcess = selected.slice(0, availableSlots);
    setBusy(true);
    try {
      const compressed = await Promise.all(toProcess.map(compress));
      const newItems: DesignPhotoItem[] = compressed.map((f) => ({
        id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
        type: "new",
        file: f,
        previewUrl: URL.createObjectURL(f),
      }));

      setItems((prev) => [...prev, ...newItems]);
    } catch {
      setError("Failed to prepare one or more photos. Please try again.");
    } finally {
      setBusy(false);
      // Reset input value so re-selecting the same file fires change event
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files?.length) {
      handleFiles(e.target.files);
    }
  }

  function handleDropZoneDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDropZoneOver(false);
    if (e.dataTransfer.files?.length) {
      handleFiles(e.dataTransfer.files);
    }
  }

  function removeItem(index: number) {
    setItems((prev) => {
      const target = prev[index];
      if (target && target.type === "new") {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  }

  function makeCover(index: number) {
    if (index === 0) return;
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      return [moved, ...copy];
    });
  }

  function moveItem(from: number, to: number) {
    if (to < 0 || to >= items.length || from === to) return;
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
  }

  // HTML5 Drag and drop reordering
  function handleCardDragStart(e: React.DragEvent, index: number) {
    setDraggedIndex(index);
    e.dataTransfer.setData("text/plain", String(index));
    e.dataTransfer.effectAllowed = "move";
  }

  function handleCardDragOver(e: React.DragEvent, index: number) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  }

  function handleCardDrop(e: React.DragEvent, dropIndex: number) {
    e.preventDefault();
    const sourceIndex = draggedIndex ?? Number(e.dataTransfer.getData("text/plain"));
    setDraggedIndex(null);
    setDragOverIndex(null);

    if (isNaN(sourceIndex) || sourceIndex === dropIndex) return;
    moveItem(sourceIndex, dropIndex);
  }

  function handleCardDragEnd() {
    setDraggedIndex(null);
    setDragOverIndex(null);
  }

  // Build photo order array for server submission
  const newFilesList = items.filter(
    (it): it is Extract<DesignPhotoItem, { type: "new" }> => it.type === "new"
  );
  const photoOrderData = items.map((item) => {
    if (item.type === "existing") {
      return { type: "existing", url: item.url };
    } else {
      const idx = newFilesList.indexOf(item);
      return { type: "new", index: idx >= 0 ? idx : 0 };
    }
  });

  // Identify any initial photos that were removed by the artist
  const initialUrls = initialPhotos.map((p) => p.url);
  const remainingExistingUrls = new Set(
    items.filter((it): it is Extract<DesignPhotoItem, { type: "existing" }> => it.type === "existing").map((it) => it.url)
  );
  const removedExistingUrls = initialUrls.filter((u) => !remainingExistingUrls.has(u));

  // Determine cover photo ID/URL for legacy backend compatibility
  const coverExisting = items[0]?.type === "existing" ? items[0].url : "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={`file-${inputId}`} className="text-base font-semibold text-plum-ink">
          {label}
        </label>
        <span className="text-xs font-medium text-muted">
          {items.length} of {max} photos added
        </span>
      </div>

      {/* Single Unified Dropzone / Upload Box */}
      {items.length < max && (
        <label
          htmlFor={`file-${inputId}`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDropZoneOver(true);
          }}
          onDragLeave={() => setIsDropZoneOver(false)}
          onDrop={handleDropZoneDrop}
          className={`flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[var(--radius-md)] border-2 border-dashed px-4 py-5 text-center transition-all ${
            isDropZoneOver
              ? "border-plum bg-blush shadow-inner scale-[1.01]"
              : "border-rose-deep/40 bg-blush/30 hover:border-plum hover:bg-blush/60"
          }`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blush text-plum shadow-xs">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <rect x="3" y="5" width="18" height="15" rx="2" />
              <circle cx="12" cy="12.5" r="3.5" />
              <path d="M8 5l1.5-2h5L16 5" />
            </svg>
          </div>
          <div>
            <p className="font-semibold text-plum text-sm sm:text-base">
              {busy ? "Preparing and compressing photos…" : "Take or choose photos"}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              Click to browse or drag & drop. The first photo will be your cover image.
            </p>
          </div>
        </label>
      )}

      {/* Hidden file input for native file selection */}
      <input
        ref={fileInputRef}
        id={`file-${inputId}`}
        name="photos"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple
        onChange={handleFileInputChange}
        className="sr-only"
      />

      {/* Hidden cover input for legacy backend compatibility */}
      <input
        ref={coverInputRef}
        name="cover"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-hidden="true"
      />

      {/* Hidden fields submitting the exact ordered sequence and deletions */}
      <input type="hidden" name="photo_order" value={JSON.stringify(photoOrderData)} />
      {coverExisting && <input type="hidden" name="cover_photo" value={coverExisting} />}
      {removedExistingUrls.map((url) => (
        <input key={url} type="hidden" name="remove_photo" value={url} />
      ))}

      {hint && <p className="text-xs text-muted leading-relaxed">{hint}</p>}
      {error && <p className="text-sm font-medium text-danger">{error}</p>}

      {/* Reorderable Photo Cards Grid */}
      {items.length > 0 && (
        <div className="space-y-2 pt-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Drag to rearrange · First image is cover
          </p>

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {items.map((item, index) => {
              const isCover = index === 0;
              const isDragging = draggedIndex === index;
              const isOver = dragOverIndex === index && draggedIndex !== index;
              const src = item.type === "existing" ? item.url : item.previewUrl;

              return (
                <li
                  key={item.id}
                  draggable
                  onDragStart={(e) => handleCardDragStart(e, index)}
                  onDragOver={(e) => handleCardDragOver(e, index)}
                  onDrop={(e) => handleCardDrop(e, index)}
                  onDragEnd={handleCardDragEnd}
                  className={`group relative flex flex-col overflow-hidden rounded-[var(--radius-md)] border bg-ivory shadow-xs transition-all duration-200 select-none ${
                    isCover
                      ? "ring-2 ring-gold border-gold/70 shadow-sm"
                      : "border-plum/15 hover:border-plum/40 hover:shadow-md"
                  } ${isDragging ? "opacity-35 scale-95" : ""} ${
                    isOver ? "border-gold ring-2 ring-gold/60 scale-[1.02]" : ""
                  }`}
                >
                  {/* Photo Thumbnail */}
                  <div className="relative aspect-square w-full overflow-hidden bg-blush/40 cursor-grab active:cursor-grabbing">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`Design photo ${index + 1}`}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 pointer-events-none"
                    />

                    {/* Cover Photo Badge or Index Pill */}
                    {isCover ? (
                      <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-0.5 text-xs font-bold text-plum-ink shadow-md">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden>
                          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                        </svg>
                        <span>Cover Photo</span>
                      </span>
                    ) : (
                      <span className="absolute top-2 left-2 z-10 rounded-full bg-plum-ink/70 px-2 py-0.5 text-[11px] font-medium text-ivory backdrop-blur-xs">
                        #{index + 1}
                      </span>
                    )}

                    {/* Remove button */}
                    <button
                      type="button"
                      onClick={() => removeItem(index)}
                      className="absolute top-2 right-2 z-10 grid h-7 w-7 place-items-center rounded-full bg-plum-ink/75 text-ivory backdrop-blur-xs transition-colors hover:bg-danger hover:text-white"
                      title="Remove this photo"
                      aria-label="Remove this photo"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>
                  </div>

                  {/* Card Controls Footer */}
                  <div className="flex items-center justify-between border-t hairline bg-blush/20 px-2 py-1.5 text-xs">
                    {!isCover ? (
                      <button
                        type="button"
                        onClick={() => makeCover(index)}
                        className="inline-flex items-center gap-1 font-semibold text-plum hover:text-plum-deep hover:underline"
                        title="Set this photo as the cover image"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                        </svg>
                        <span>Set Cover</span>
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-gold">Primary</span>
                    )}

                    {/* Step Reorder Controls (for Mobile & Keyboard accessibility) */}
                    <div className="flex items-center gap-0.5 ml-auto">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveItem(index, index - 1)}
                        className="grid h-6 w-6 place-items-center rounded text-muted hover:bg-blush hover:text-plum disabled:opacity-30 disabled:hover:bg-transparent"
                        title="Move photo earlier"
                        aria-label="Move photo earlier"
                      >
                        ◀
                      </button>
                      <button
                        type="button"
                        disabled={index === items.length - 1}
                        onClick={() => moveItem(index, index + 1)}
                        className="grid h-6 w-6 place-items-center rounded text-muted hover:bg-blush hover:text-plum disabled:opacity-30 disabled:hover:bg-transparent"
                        title="Move photo later"
                        aria-label="Move photo later"
                      >
                        ▶
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
