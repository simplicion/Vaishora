import { afterEach, describe, expect, it, vi } from "vitest";
import { createPlacesSessionToken } from "@/lib/places-session";

const PLACES_SESSION_RE = /^[A-Za-z0-9_-]{8,64}$/;

describe("createPlacesSessionToken", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("generates an alphanumeric token accepted by the places API schema", () => {
    const token = createPlacesSessionToken();
    expect(token).toMatch(PLACES_SESSION_RE);
    expect(token.length).toBeLessThanOrEqual(32);
  });

  it("falls back cleanly when crypto.randomUUID is unavailable", () => {
    vi.stubGlobal("crypto", {});
    const token = createPlacesSessionToken();
    expect(token).toMatch(PLACES_SESSION_RE);
    expect(token.length).toBeLessThanOrEqual(32);
  });
});
