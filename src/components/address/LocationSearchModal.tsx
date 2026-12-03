"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { HYDERABAD_LOCALITY_COORDS } from "@/lib/geo";
import { useAnimatedPresence } from "@/lib/useAnimatedPresence";

export interface LocationOption {
  name: string;
  lat?: number | null;
  lng?: number | null;
  zone?: string;
}

export interface LocationSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (locality: string, coord: { lat: number; lng: number } | null) => void;
  currentLocality: string;
  localities?: LocationOption[];
  localityCounts?: Record<string, number>;
  itemNoun?: "design" | "artist";
}

export const KNOWN_LOCALITY_COORDS: Record<string, { lat: number; lng: number }> = {
  "Gachibowli": { lat: 17.4401, lng: 78.3489 },
  "Kondapur": { lat: 17.4687, lng: 78.3578 },
  "Madhapur": { lat: 17.4483, lng: 78.3915 },
  "Hitec City": { lat: 17.4474, lng: 78.3762 },
  "Jubilee Hills": { lat: 17.4319, lng: 78.4074 },
  "Banjara Hills": { lat: 17.4156, lng: 78.4357 },
  "Kukatpally": { lat: 17.4933, lng: 78.3995 },
  "Miyapur": { lat: 17.4968, lng: 78.3547 },
  "Begumpet": { lat: 17.4435, lng: 78.4684 },
  "Secunderabad": { lat: 17.4399, lng: 78.4983 },
  "Dilsukhnagar": { lat: 17.3688, lng: 78.5247 },
  "Mehdipatnam": { lat: 17.3916, lng: 78.4411 },
  "Manikonda": { lat: 17.4042, lng: 78.3789 },
  "Financial District": { lat: 17.4168, lng: 78.3418 },
  "Tolichowki": { lat: 17.4018, lng: 78.4124 },
  "Ameerpet": { lat: 17.4375, lng: 78.4483 },
  "Somajiguda": { lat: 17.4267, lng: 78.4594 },
  "Himayatnagar": { lat: 17.3999, lng: 78.4894 },
  "Abids": { lat: 17.3913, lng: 78.4738 },
  "Charminar": { lat: 17.3616, lng: 78.4747 },
  "Attapur": { lat: 17.3687, lng: 78.4312 },
  "Uppal": { lat: 17.4019, lng: 78.5602 },
  "Nagole": { lat: 17.3752, lng: 78.5608 },
  "LB Nagar": { lat: 17.3457, lng: 78.5522 },
  "Alwal": { lat: 17.5024, lng: 78.5108 },
  "Kompally": { lat: 17.5381, lng: 78.4856 },
  "Nizampet": { lat: 17.5186, lng: 78.3812 },
  "Chandanagar": { lat: 17.4925, lng: 78.3275 },
  "Lingampally": { lat: 17.4851, lng: 78.3197 },
  "Sainikpuri": { lat: 17.4897, lng: 78.5539 },
  "Meerpet": { lat: 17.3218, lng: 78.5372 },
};

export const POPULAR_AREAS = [
  "All Hyderabad",
  "Gachibowli",
  "Kondapur",
  "Madhapur",
  "Banjara Hills",
  "Jubilee Hills",
  "Kukatpally",
  "Secunderabad",
];

export function resolveLocalityCoord(
  name: string,
  localities: LocationOption[] = [],
): { lat: number; lng: number } | null {
  const fromDb = localities.find((l) => l.name.toLowerCase() === name.toLowerCase());
  if (fromDb && fromDb.lat != null && fromDb.lng != null) {
    return { lat: fromDb.lat, lng: fromDb.lng };
  }
  const exactKnown = KNOWN_LOCALITY_COORDS[name] ?? HYDERABAD_LOCALITY_COORDS[name];
  if (exactKnown) return { lat: exactKnown.lat, lng: exactKnown.lng };
  return null;
}

export function LocationSearchModal({
  open,
  onClose,
  onSelect,
  currentLocality,
  localities = [],
  localityCounts,
  itemNoun = "design",
}: LocationSearchModalProps) {
  const [query, setQuery] = useState("");
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState("");
  const [prevOpen, setPrevOpen] = useState(open);
  const inputRef = useRef<HTMLInputElement>(null);
  const { rendered, closing } = useAnimatedPresence(open, 220);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setQuery("");
      setLocError("");
    }
  }

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 100);
    return () => clearTimeout(t);
  }, [open]);

  const closeModal = () => {
    setLocError("");
    onClose();
  };

  const allLocalities = useMemo(() => {
    const map = new Map<string, { name: string; coord: { lat: number; lng: number } | null }>();
    const source = localities.length > 0 ? localities : Object.keys(KNOWN_LOCALITY_COORDS).map((name) => ({ name }));
    for (const l of source) {
      map.set(l.name.toLowerCase(), {
        name: l.name,
        coord: resolveLocalityCoord(l.name, localities),
      });
    }
    if (localityCounts) {
      for (const name of Object.keys(localityCounts)) {
        if (!map.has(name.toLowerCase())) {
          map.set(name.toLowerCase(), {
            name,
            coord: resolveLocalityCoord(name, localities),
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const ca = localityCounts?.[a.name] ?? 0;
      const cb = localityCounts?.[b.name] ?? 0;
      if ((ca > 0) !== (cb > 0)) return ca > 0 ? -1 : 1;
      if (ca !== cb) return cb - ca;
      return a.name.localeCompare(b.name);
    });
  }, [localities, localityCounts]);

  const filteredLocalities = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allLocalities;
    return allLocalities.filter((loc) => loc.name.toLowerCase().includes(q));
  }, [allLocalities, query]);

  const handleDetectGPS = () => {
    if (!navigator.geolocation) {
      setLocError("Location detection is not supported on this device.");
      return;
    }
    setLocating(true);
    setLocError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const { latitude, longitude } = pos.coords;
        onSelect("Near me (GPS)", { lat: latitude, lng: longitude });
        closeModal();
      },
      (err) => {
        setLocating(false);
        setLocError(
          err.code === 1
            ? "Permission denied. Please select your area manually."
            : "Could not detect location. Please choose from the list."
        );
      },
      { timeout: 8000, enableHighAccuracy: false }
    );
  };

  if (!rendered) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-search-title"
    >
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-plum-deep/50 backdrop-blur-xs ${
          closing ? "animate-backdrop-out pointer-events-none" : "animate-backdrop-in"
        }`}
        onClick={closeModal}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div
        className={`relative z-50 flex max-h-[85svh] w-full max-w-lg flex-col rounded-t-[24px] sm:rounded-[24px] bg-ivory shadow-2xl border hairline ${
          closing ? "animate-sheet-down pointer-events-none" : "animate-sheet-up"
        }`}
      >
        {/* Handle */}
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-plum/20 sm:hidden" aria-hidden />

        {/* Header */}
        <div className="flex items-center justify-between border-b hairline px-5 py-3.5">
          <div className="flex items-center gap-2">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-plum">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
              <circle cx="12" cy="9" r="2.5" />
            </svg>
            <h2 id="location-search-title" className="font-display text-lg font-semibold text-plum">
              Select Your Area
            </h2>
          </div>
          <button
            type="button"
            onClick={closeModal}
            className="grid h-8 w-8 place-items-center rounded-full bg-blush/60 text-plum hover:bg-blush active:scale-95 transition-all"
            aria-label="Close location search"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Search Input Box */}
        <div className="p-4 border-b hairline bg-white/70">
          <div className="relative">
            <svg
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type area e.g. Gachibowli, Meerpet, Banjara Hills…"
              className="w-full rounded-[var(--radius-sm)] border hairline bg-white py-2.5 pl-9 pr-8 text-sm focus:border-plum focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted hover:text-plum"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {/* GPS Quick Action */}
          <div className="mt-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={handleDetectGPS}
              disabled={locating}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-plum hover:text-plum-ink transition-colors"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={locating ? "animate-spin" : ""}>
                <circle cx="12" cy="12" r="10" />
                <line x1="22" y1="12" x2="18" y2="12" />
                <line x1="6" y1="12" x2="2" y2="12" />
                <line x1="12" y1="6" x2="12" y2="2" />
                <line x1="12" y1="22" x2="12" y2="18" />
              </svg>
              <span>{locating ? "Detecting location…" : "Use Current Location (GPS)"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSelect("All Hyderabad", null);
                closeModal();
              }}
              className="text-xs font-medium text-rose-deep hover:underline"
            >
              Reset to All Hyderabad
            </button>
          </div>
          {locError && <p className="mt-1 text-xs text-rose-deep">{locError}</p>}
        </div>

        {/* Scrollable Locations List */}
        <div className="flex-1 overflow-y-auto p-4 overscroll-contain space-y-1 max-h-[50svh]">
          {filteredLocalities.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted">
              <p>No area found matching &ldquo;{query}&rdquo;</p>
              <button
                type="button"
                onClick={() => {
                  onSelect(query.trim(), null);
                  closeModal();
                }}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-plum hover:underline"
              >
                Use &ldquo;{query.trim()}&rdquo; anyway →
              </button>
            </div>
          ) : (
            filteredLocalities.map((loc) => {
              const isSelected = currentLocality === loc.name;
              const count = localityCounts ? (localityCounts[loc.name] ?? 0) : null;
              return (
                <button
                  key={loc.name}
                  type="button"
                  onClick={() => {
                    onSelect(loc.name, loc.coord);
                    closeModal();
                  }}
                  className={`flex w-full items-center justify-between rounded-[var(--radius-sm)] px-3 py-2.5 text-left text-xs transition-colors ${
                    isSelected
                      ? "bg-plum text-ivory font-semibold shadow-xs"
                      : "hover:bg-blush/60 text-plum-ink"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`flex-none ${isSelected ? "text-ivory" : "text-muted"}`}>
                      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
                      <circle cx="12" cy="9" r="2.5" />
                    </svg>
                    <span className="truncate">{loc.name}</span>
                  </span>
                  <span className="flex items-center gap-2 flex-none ml-2">
                    {count !== null && (
                      <span
                        className={`text-[11px] tabular-nums ${
                          isSelected
                            ? "text-ivory/90"
                            : count > 0
                              ? "font-semibold text-plum"
                              : "text-muted"
                        }`}
                      >
                        {count} {count === 1 ? itemNoun : `${itemNoun}s`}
                      </span>
                    )}
                    {isSelected && (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
