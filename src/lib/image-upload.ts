export const MAX_DESIGN_PHOTOS = 10;
export const MAX_IMAGE_MB = 10;
export const MAX_IMAGE_BYTES = MAX_IMAGE_MB * 1024 * 1024;

const MAX_EDGE_PX = 2048;
const OPTIMIZED_QUALITY = 0.92;
const SKIP_SMALL_BYTES = 450 * 1024;
const SUPPORTED_EXT_RE = /\.(jpe?g|png|webp|heic|heif)$/i;
const SUPPORTED_MIME_RE = /^image\/(jpeg|png|webp|heic|heif)$/;

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function isSupportedImageFile(file: File): boolean {
  return SUPPORTED_MIME_RE.test(file.type) || SUPPORTED_EXT_RE.test(file.name);
}

export function validateImageFile(file: File, maxBytes = MAX_IMAGE_BYTES): string | null {
  if (!isSupportedImageFile(file)) {
    return `"${file.name}" is not a supported image (use JPG, PNG, WebP, or HEIC).`;
  }
  if (file.size === 0) {
    return `"${file.name}" is empty.`;
  }
  if (file.size > maxBytes) {
    return `"${file.name}" is ${formatFileSize(file.size)} — max ${Math.round(maxBytes / (1024 * 1024))} MB per image.`;
  }
  return null;
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mime: "image/webp" | "image/jpeg",
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

function replaceExtension(filename: string, ext: string): string {
  const base = filename.replace(/\.[^.]+$/, "") || "photo";
  return `${base}.${ext}`;
}

/**
 * Optimizes and compresses an image in the browser using high-quality resampling and visually
 * lossless WebP (q=0.92) with JPEG fallback, preserving crispness while avoiding bloat.
 */
export async function optimizeImageForUpload(file: File): Promise<File> {
  if (!isSupportedImageFile(file)) return file;
  const isHeic = /^image\/(heic|heif)$/.test(file.type) || /\.(heic|heif)$/i.test(file.name);

  try {
    const bmp = await createImageBitmap(file, {
      imageOrientation: "from-image",
    } as ImageBitmapOptions);

    const maxDim = Math.max(bmp.width, bmp.height);
    const scale = maxDim > 0 ? Math.min(1, MAX_EDGE_PX / maxDim) : 1;

    if (scale === 1 && !isHeic && file.type === "image/webp" && file.size <= SKIP_SMALL_BYTES) {
      bmp.close();
      return file;
    }

    const width = Math.max(1, Math.round(bmp.width * scale));
    const height = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bmp.close();
      return file;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, width, height);
    bmp.close();

    // Prefer visually lossless WebP; fall back to high-quality JPEG if WebP encoding isn't supported.
    let blob = await encodeCanvas(canvas, "image/webp", OPTIMIZED_QUALITY);
    let outMime: "image/webp" | "image/jpeg" = "image/webp";
    let outExt = "webp";

    if (!blob || blob.type !== "image/webp") {
      blob = await encodeCanvas(canvas, "image/jpeg", OPTIMIZED_QUALITY);
      outMime = "image/jpeg";
      outExt = "jpg";
    }

    if (!blob) return file;

    // Never degrade or enlarge an already well-sized native photo if no resizing was needed.
    if (scale === 1 && !isHeic && blob.size >= file.size) {
      return file;
    }

    return new File([blob], replaceExtension(file.name, outExt), { type: outMime });
  } catch {
    return file;
  }
}

export async function prepareImageFiles(
  fileList: FileList | File[],
  availableSlots: number,
  maxCount: number,
  maxBytes = MAX_IMAGE_BYTES,
): Promise<{ files: File[]; error: string }> {
  const chosen = Array.from(fileList);
  const notes: string[] = [];

  if (availableSlots <= 0) {
    return { files: [], error: `Maximum ${maxCount} photos allowed.` };
  }

  const valid: File[] = [];
  for (const f of chosen) {
    const err = validateImageFile(f, maxBytes);
    if (err) {
      notes.push(err);
      continue;
    }
    valid.push(f);
  }

  if (valid.length > availableSlots) {
    notes.push(`Only ${availableSlots} more photo${availableSlots > 1 ? "s" : ""} added (max ${maxCount}).`);
  }

  const slice = valid.slice(0, availableSlots);
  const optimized = await Promise.all(slice.map(optimizeImageForUpload));

  // Double check compressed outputs still fit server per-image limit.
  const accepted: File[] = [];
  for (const f of optimized) {
    if (f.size > maxBytes) {
      notes.push(`"${f.name}" is still ${formatFileSize(f.size)} after optimization — max ${Math.round(maxBytes / (1024 * 1024))} MB.`);
      continue;
    }
    accepted.push(f);
  }

  return { files: accepted, error: notes.join(" ") };
}
