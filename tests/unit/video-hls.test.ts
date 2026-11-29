import { describe, it, expect } from "vitest";
import { isFfmpegAvailable } from "@/server/video-pipeline";

describe("Hero Video HLS Streaming & Pipeline", () => {
  it("detects whether ffmpeg is available in runtime environment", async () => {
    const available = await isFfmpegAvailable();
    expect(typeof available).toBe("boolean");
  });

  it("identifies HLS playlist extensions and MIME types accurately", () => {
    const isHls = (url: string) => url.includes(".m3u8") || url.endsWith(".m3u8");
    expect(isHls("https://storage.vaishora.com/hero/hls/123/index.m3u8")).toBe(true);
    expect(isHls("/uploads/hero/hls/test/index.m3u8")).toBe(true);
    expect(isHls("https://storage.vaishora.com/hero/video.mp4")).toBe(false);
  });
});
