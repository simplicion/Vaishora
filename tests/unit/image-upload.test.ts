import { describe, expect, it } from "vitest";
import {
  formatFileSize,
  MAX_DESIGN_PHOTOS,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_MB,
  prepareImageFiles,
  validateImageFile,
} from "@/lib/image-upload";

function mockImageFile(name: string, bytes: number, type = "image/jpeg"): File {
  const buf = new Uint8Array(Math.min(bytes, 64));
  const f = new File([buf], name, { type });
  Object.defineProperty(f, "size", { value: bytes });
  return f;
}

describe("image upload helpers", () => {
  it("enforces max 10 design photos and 10 MB per-image limits", () => {
    expect(MAX_DESIGN_PHOTOS).toBe(10);
    expect(MAX_IMAGE_MB).toBe(10);
    expect(MAX_IMAGE_BYTES).toBe(10 * 1024 * 1024);

    const ok = mockImageFile("mehendi.webp", 2 * 1024 * 1024, "image/webp");
    expect(validateImageFile(ok)).toBeNull();

    const tooBig = mockImageFile("huge.jpg", MAX_IMAGE_BYTES + 1, "image/jpeg");
    expect(validateImageFile(tooBig)).toContain("max 10 MB per image");

    const badType = mockImageFile("clip.mp4", 1024, "video/mp4");
    expect(validateImageFile(badType)).toContain("not a supported image");
  });

  it("formats file sizes clearly", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(150 * 1024)).toBe("150 KB");
    expect(formatFileSize(2.5 * 1024 * 1024)).toBe("2.5 MB");
  });

  it("caps prepared batch at available slots and skips oversized files", async () => {
    const valid1 = mockImageFile("a.webp", 200 * 1024, "image/webp");
    const oversize = mockImageFile("b.jpg", MAX_IMAGE_BYTES + 1024, "image/jpeg");
    const valid2 = mockImageFile("c.webp", 300 * 1024, "image/webp");

    const res = await prepareImageFiles([valid1, oversize, valid2], 1, 10);
    expect(res.files).toHaveLength(1);
    expect(res.files[0].name).toBe("a.webp");
    expect(res.error).toContain("max 10 MB per image");
    expect(res.error).toContain("Only 1 more photo added (max 10)");
  });
});
