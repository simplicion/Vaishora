import { afterEach, describe, expect, it, vi } from "vitest";
import { adminPortalHref, artistPortalHref, mainSiteHref } from "@/lib/urls";

describe("urls helpers", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("falls back to relative paths when public URL env vars are unset", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_ARTIST_URL", "");
    vi.stubEnv("NEXT_PUBLIC_ADMIN_URL", "");

    expect(mainSiteHref("/")).toBe("/");
    expect(artistPortalHref()).toBe("/artist-portal");
    expect(adminPortalHref()).toBe("/admin");
  });

  it("uses configured env origins for storefront, artist portal, and admin portal", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.vaishora.com/");
    vi.stubEnv("NEXT_PUBLIC_ARTIST_URL", "https://artist.vaishora.com/");
    vi.stubEnv("NEXT_PUBLIC_ADMIN_URL", "https://admin.vaishora.com/");

    expect(mainSiteHref("/")).toBe("https://www.vaishora.com/");
    expect(mainSiteHref("/account?artist=1")).toBe("https://www.vaishora.com/account?artist=1");
    expect(artistPortalHref()).toBe("https://artist.vaishora.com/artist-portal");
    expect(adminPortalHref()).toBe("https://admin.vaishora.com/admin");
  });
});
