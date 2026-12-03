import { useCallback, useRef } from "react";

/** Generates a Google Places autocomplete/resolve session token (8-64 alphanumeric chars). */
export function createPlacesSessionToken(): string {
  const raw =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}${Math.random()}`;
  return raw.replace(/[^A-Za-z0-9]/g, "").slice(0, 32);
}

/**
 * Lazily provides a per-mount Google Places session token without calling
 * `crypto.randomUUID()` during render/SSR, keeping Next.js Cache Components
 * static prerendering intact.
 */
export function usePlacesSession(): () => string {
  const ref = useRef<string>("");
  return useCallback(() => {
    if (!ref.current) {
      ref.current = createPlacesSessionToken();
    }
    return ref.current;
  }, []);
}
