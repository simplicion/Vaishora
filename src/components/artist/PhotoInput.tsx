"use client";

import { useEffect, useRef, useState } from "react";

const MAX_EDGE = 1800;
const QUALITY = 0.85;

/** Downscales a phone photo to ≤1800px JPEG in the browser so uploads stay small and fast. */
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

interface SelectedFile {
  id: string;
  file: File;
  previewUrl: string;
}

/**
 * File input for photos: compresses in the browser, supports drag-and-drop reordering,
 * individual photo deletion, and keeps working inside a normal <form>.
 */
export function PhotoInput({
  name,
  label,
  multiple = false,
  max = 8,
  hint,
  required = false,
}: {
  name: string;
  label: string;
  multiple?: boolean;
  max?: number;
  hint?: string;
  required?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isDropOver, setIsDropOver] = useState(false);

  // Sync DataTransfer to native input whenever selectedFiles changes
  useEffect(() => {
    if (!input.current) return;
    try {
      const dt = new DataTransfer();
      for (const item of selectedFiles) {
        dt.items.add(item.file);
      }
      input.current.files = dt.files;
    } catch {
      // DataTransfer not supported in very old browsers
    }
  }, [selectedFiles]);

  // Clean up object URLs on change or unmount
  const filesRef = useRef(selectedFiles);
  filesRef.current = selectedFiles;
  useEffect(() => {
    return () => {
      filesRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    };
  }, []);

  // Clear previews when form resets
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const onReset = () => {
      setSelectedFiles((prev) => {
        prev.forEach((it) => URL.revokeObjectURL(it.previewUrl));
        return [];
      });
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  async function addFiles(fileList: FileList | File[]) {
    setError("");
    const availableSlots = multiple ? max - selectedFiles.length : 1;
    if (availableSlots <= 0) {
      setError(`You can select up to ${max} photos.`);
      return;
    }

    const chosen = Array.from(fileList);
    if (multiple && chosen.length > availableSlots) {
      setError(`Only ${availableSlots} more photo${availableSlots > 1 ? "s" : ""} were added (limit: ${max}).`);
    }

    const toProcess = multiple ? chosen.slice(0, availableSlots) : chosen.slice(0, 1);
    setBusy(true);
    try {
      const compressed = await Promise.all(toProcess.map(compress));
      const newItems: SelectedFile[] = compressed.map((f) => ({
        id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
        file: f,
        previewUrl: URL.createObjectURL(f),
      }));

      setSelectedFiles((prev) => (multiple ? [...prev, ...newItems] : newItems));
    } catch {
      setError("Failed to process selected photos.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files?.length) {
      addFiles(e.target.files);
    }
  }

  function removeItem(index: number) {
    setSelectedFiles((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  }

  function moveItem(from: number, to: number) {
    if (to < 0 || to >= selectedFiles.length || from === to) return;
    setSelectedFiles((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
  }

  return (
    <div className="field">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={`photo-${name}`}>{label}</label>
        {multiple && selectedFiles.length > 0 && (
          <span className="text-xs text-muted">
            {selectedFiles.length} of {max} selected
          </span>
        )}
      </div>

      {(!multiple && selectedFiles.length > 0) ? (
        <div className="relative mt-1 flex items-center gap-4 rounded-[var(--radius-md)] border border-plum/20 bg-blush/20 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={selectedFiles[0].previewUrl}
            alt="Selected preview"
            className="h-20 w-20 flex-none rounded-[var(--radius-sm)] object-cover shadow-xs"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-plum">{selectedFiles[0].file.name}</p>
            <p className="text-xs text-muted">{(selectedFiles[0].file.size / 1024).toFixed(0)} KB · Ready to upload</p>
            <div className="mt-2 flex items-center gap-2">
              <label
                htmlFor={`photo-${name}`}
                className="btn btn-secondary btn-xs cursor-pointer"
              >
                Change photo
              </label>
              <button
                type="button"
                onClick={() => removeItem(0)}
                className="btn btn-xs text-danger hover:bg-danger/10"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <label
          htmlFor={`photo-${name}`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDropOver(true);
          }}
          onDragLeave={() => setIsDropOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDropOver(false);
            if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
          }}
          className={`flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] border-2 border-dashed px-4 py-4 text-center text-sm text-plum transition-all ${
            isDropOver
              ? "border-plum bg-blush shadow-inner"
              : "border-rose-deep/40 bg-blush/40 hover:bg-blush hover:border-plum"
          }`}
        >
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
          <span className="font-semibold">
            {busy ? "Preparing photos…" : multiple ? "Take or choose photos" : "Take or choose a photo"}
          </span>
          <span className="text-xs text-muted">
            JPEG, PNG or WebP. Large photos are resized automatically.
          </span>
        </label>
      )}

      <input
        ref={input}
        id={`photo-${name}`}
        name={name}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple={multiple}
        required={required && selectedFiles.length === 0}
        onChange={handleFileInputChange}
        className="sr-only"
      />

      {hint && <p className="field-hint">{hint}</p>}
      {error && <p className="field-error">{error}</p>}

      {/* Multiple Photos Reorderable Grid */}
      {multiple && selectedFiles.length > 0 && (
        <div className="space-y-1.5 pt-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Selected photos (drag or use arrows to rearrange)
          </p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {selectedFiles.map((item, index) => (
              <li
                key={item.id}
                draggable
                onDragStart={(e) => {
                  setDraggedIndex(index);
                  e.dataTransfer.setData("text/plain", String(index));
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverIndex !== index) setDragOverIndex(index);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const from = draggedIndex ?? Number(e.dataTransfer.getData("text/plain"));
                  setDraggedIndex(null);
                  setDragOverIndex(null);
                  if (!isNaN(from) && from !== index) moveItem(from, index);
                }}
                onDragEnd={() => {
                  setDraggedIndex(null);
                  setDragOverIndex(null);
                }}
                className={`group relative flex flex-col overflow-hidden rounded-[var(--radius-sm)] border bg-ivory shadow-xs transition-all ${
                  draggedIndex === index ? "opacity-30" : ""
                } ${dragOverIndex === index && draggedIndex !== index ? "border-gold ring-2 ring-gold/60" : "border-plum/15"}`}
              >
                <div className="relative aspect-square w-full cursor-grab active:cursor-grabbing">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.previewUrl}
                    alt={`Selected photo ${index + 1}`}
                    className="h-full w-full object-cover pointer-events-none"
                  />
                  <span className="absolute top-1 left-1 z-10 rounded-full bg-plum-ink/75 px-1.5 py-0.2 text-[10px] font-semibold text-ivory">
                    #{index + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(index)}
                    className="absolute top-1 right-1 z-10 grid h-6 w-6 place-items-center rounded-full bg-plum-ink/80 text-ivory transition-colors hover:bg-danger"
                    title="Remove"
                    aria-label="Remove"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
                <div className="flex items-center justify-between bg-blush/20 px-1.5 py-1 text-xs">
                  <span className="truncate text-[10px] text-muted">{item.file.name}</span>
                  <div className="flex items-center gap-0.5 flex-none">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveItem(index, index - 1)}
                      className="grid h-5 w-5 place-items-center rounded text-muted hover:bg-blush hover:text-plum disabled:opacity-20"
                      title="Move left"
                    >
                      ◀
                    </button>
                    <button
                      type="button"
                      disabled={index === selectedFiles.length - 1}
                      onClick={() => moveItem(index, index + 1)}
                      className="grid h-5 w-5 place-items-center rounded text-muted hover:bg-blush hover:text-plum disabled:opacity-20"
                      title="Move right"
                    >
                      ▶
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
