import { describe, expect, it } from "vitest";
import { isDevtoolsShortcut, isLocalHostname, isZoomShortcut, shouldLockClient } from "@/lib/live-guard";

describe("live-guard", () => {
  it("treats local hostnames cleanly and never locks local or non-production environments", () => {
    for (const host of ["localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]", "vaishora.local", "preview.localhost", ""]) {
      expect(isLocalHostname(host)).toBe(true);
      expect(shouldLockClient({ nodeEnv: "production", hostname: host })).toBe(false);
    }

    expect(shouldLockClient({ nodeEnv: "development", hostname: "vaishora.vercel.app" })).toBe(false);
    expect(shouldLockClient({ nodeEnv: "test", hostname: "vaishora.com" })).toBe(false);
    expect(shouldLockClient({ nodeEnv: "production", hostname: "vaishora.vercel.app" })).toBe(true);
    expect(shouldLockClient({ nodeEnv: "production", hostname: "vaishora.com" })).toBe(true);
  });

  it("identifies DevTools and browser zoom keyboard shortcuts cleanly", () => {
    expect(isDevtoolsShortcut({ key: "F12", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })).toBe(true);
    expect(isDevtoolsShortcut({ key: "I", ctrlKey: true, metaKey: false, shiftKey: true, altKey: false })).toBe(true);
    expect(isDevtoolsShortcut({ key: "j", ctrlKey: true, metaKey: false, shiftKey: true, altKey: false })).toBe(true);
    expect(isDevtoolsShortcut({ key: "i", ctrlKey: false, metaKey: true, shiftKey: false, altKey: true })).toBe(true);
    expect(isDevtoolsShortcut({ key: "u", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false })).toBe(true);
    expect(isDevtoolsShortcut({ key: "c", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false })).toBe(false);

    expect(isZoomShortcut({ key: "+", ctrlKey: true, metaKey: false })).toBe(true);
    expect(isZoomShortcut({ key: "=", code: "Equal", ctrlKey: false, metaKey: true })).toBe(true);
    expect(isZoomShortcut({ key: "-", ctrlKey: true, metaKey: false })).toBe(true);
    expect(isZoomShortcut({ key: "0", ctrlKey: true, metaKey: false })).toBe(true);
    expect(isZoomShortcut({ key: "a", ctrlKey: true, metaKey: false })).toBe(false);
  });
});
