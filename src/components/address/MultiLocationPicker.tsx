"use client";

import { useEffect, useRef, useState, useId } from "react";
import { useAnimatedPresence } from "@/lib/useAnimatedPresence";

export interface LocationTag {
  id?: number;
  name: string;
  placeId?: string;
  zone?: string;
}

interface MultiLocationPickerProps {
  id?: string;
  name?: string;
  label?: string;
  hint?: string;
  optional?: boolean;
  required?: boolean;
  placeholder?: string;
  defaultValue?: string | number[] | LocationTag[];
  value?: LocationTag[];
  onChange?: (tags: LocationTag[]) => void;
  mode?: "text" | "id";
  /** Available known localities for quick selection or ID resolution */
  availableLocalities?: Array<{ id: number; name: string; zone?: string }>;
  className?: string;
}

type Suggestion = { placeId: string; main: string; secondary: string };

const newSession = () =>
  (crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`)
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 32);

// Standard top Hyderabad areas for instant one-click selection
const TOP_HYDERABAD_AREAS = [
  "Kondapur",
  "Gachibowli",
  "Madhapur",
  "Hitec City",
  "Jubilee Hills",
  "Banjara Hills",
  "Kukatpally",
  "Miyapur",
  "Begumpet",
  "Secunderabad",
  "Manikonda",
  "Financial District",
  "Tolichowki",
  "Ameerpet",
  "Somajiguda",
  "Dilsukhnagar",
];

function dedupeLocalities<T extends { id?: number; name: string; zone?: string }>(
  list: T[]
): T[] {
  const seenIds = new Set<number>();
  const seenNames = new Set<string>();
  const out: T[] = [];
  for (const item of list) {
    const norm = item.name.trim().toLowerCase();
    if (!norm) continue;
    if (item.id != null && seenIds.has(item.id)) continue;
    if (seenNames.has(norm)) continue;
    if (item.id != null) seenIds.add(item.id);
    seenNames.add(norm);
    out.push(item);
  }
  return out;
}

function parseInitial(
  initial?: string | number[] | LocationTag[],
  knownList?: Array<{ id: number; name: string; zone?: string }>
): LocationTag[] {
  if (!initial) return [];
  const list: LocationTag[] = [];
  const seenIds = new Set<number>();
  const seenNames = new Set<string>();

  const add = (tag: LocationTag) => {
    const norm = tag.name.trim().toLowerCase();
    if (!norm) return;
    if (tag.id != null && seenIds.has(tag.id)) return;
    if (seenNames.has(norm)) return;
    if (tag.id != null) seenIds.add(tag.id);
    seenNames.add(norm);
    list.push(tag);
  };

  if (Array.isArray(initial)) {
    if (initial.length === 0) return [];
    if (typeof initial[0] === "number") {
      const ids = initial as number[];
      for (const id of ids) {
        const found = knownList?.find((k) => k.id === id);
        add({ id, name: found?.name ?? `Area #${id}`, zone: found?.zone });
      }
      return list;
    }
    if (typeof initial[0] === "object") {
      for (const tag of initial as LocationTag[]) {
        add(tag);
      }
      return list;
    }
  }
  if (typeof initial === "string") {
    const raw = initial
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const name of raw) {
      const found = knownList?.find(
        (k) => k.name.toLowerCase() === name.toLowerCase()
      );
      add({ id: found?.id, name: found?.name ?? name, zone: found?.zone });
    }
    return list;
  }
  return [];
}

/**
 * Centralized Multi-Location Tag Component with Google Maps Places API.
 * When clicked, opens a full search modal where the user can search and select
 * multiple locations across Hyderabad. Renders selected locations as removable chips/tags.
 */
export function MultiLocationPicker({
  id: explicitId,
  name = "localities",
  label,
  hint,
  optional = false,
  required = false,
  placeholder = "Click to search and add areas using Google Maps...",
  defaultValue,
  value,
  onChange,
  mode = "text",
  availableLocalities = [],
  className = "",
}: MultiLocationPickerProps) {
  const generatedId = useId();
  const fieldId = explicitId || `loc-picker-${generatedId}`;

  const [open, setOpen] = useState(false);
  const { rendered, closing } = useAnimatedPresence(open, 220);
  const [internalTags, setInternalTags] = useState<LocationTag[]>(() =>
    parseInitial(defaultValue, availableLocalities)
  );
  const [session, setSession] = useState(newSession);
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [knownLocalities, setKnownLocalities] = useState(() =>
    dedupeLocalities(availableLocalities)
  );
  const [errorMsg, setErrorMsg] = useState("");

  const searchInputRef = useRef<HTMLInputElement>(null);

  const tags = value ?? internalTags;

  // Load known localities if not provided
  useEffect(() => {
    if (knownLocalities.length > 0) return;
    fetch("/api/localities")
      .then((r) => r.json())
      .then((j) => {
        if (Array.isArray(j.localities)) {
          const raw = j.localities as Array<{ id: number; name: string; zone?: string }>;
          const deduped = dedupeLocalities(raw);
          setKnownLocalities(deduped);
          // If we had initial tags that didn't have IDs yet, match them
          setInternalTags((prev) =>
            prev.map((t) => {
              if (t.id) return t;
              const match = deduped.find(
                (k) => k.name.toLowerCase() === t.name.toLowerCase()
              );
              return match ? { ...t, id: match.id, zone: match.zone } : t;
            })
          );
        }
      })
      .catch(() => {});
  }, [knownLocalities.length]);

  // Lock scroll and focus search input on open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    setTimeout(() => searchInputRef.current?.focus(), 50);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Debounced Google Maps autocomplete for Hyderabad regions
  useEffect(() => {
    if (!open || query.trim().length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      setErrorMsg("");
      try {
        const res = await fetch("/api/places/autocomplete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: query.trim(), session, kind: "region" }),
          signal: ctrl.signal,
        });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error ?? "Search failed");
        setSuggestions(j.suggestions ?? []);
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setErrorMsg((e as Error).message || "Could not fetch suggestions");
        }
      } finally {
        setSearching(false);
      }
    }, 220);

    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, session, open]);

  function updateTags(next: LocationTag[]) {
    if (!value) setInternalTags(next);
    onChange?.(next);
  }

  function removeTag(name: string, id?: number, e?: React.MouseEvent) {
    e?.stopPropagation();
    const norm = name.trim().toLowerCase();
    const next = tags.filter((t) => {
      if (id != null && t.id != null && t.id === id) return false;
      return t.name.trim().toLowerCase() !== norm;
    });
    updateTags(next);
  }

  async function addTag(tag: { name: string; placeId?: string; id?: number }) {
    const cleanName = tag.name.trim();
    if (!cleanName) return;

    // Check if locality is known in DB
    const known = knownLocalities.find(
      (k) =>
        (tag.id != null && k.id === tag.id) ||
        k.name.toLowerCase() === cleanName.toLowerCase()
    );

    let localityId = tag.id ?? known?.id;

    // Check if already selected by name OR by locality id
    const exists = tags.some(
      (t) =>
        t.name.toLowerCase() === cleanName.toLowerCase() ||
        (localityId != null && t.id != null && t.id === localityId)
    );
    if (exists) {
      // Toggle off if already selected
      removeTag(cleanName, localityId);
      return;
    }

    // If in ID mode and localityId is missing but we have a placeId, resolve it
    if (mode === "id" && !localityId && tag.placeId) {
      setResolvingId(tag.placeId);
      try {
        const res = await fetch("/api/places/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ placeId: tag.placeId, session }),
        });
        const j = await res.json();
        if (j.locality?.id) {
          localityId = j.locality.id;
          // If this resolved ID is already in tags, don't duplicate
          if (tags.some((t) => t.id === localityId)) {
            return;
          }
          setKnownLocalities((prev) => {
            if (prev.some((k) => k.id === j.locality.id || k.name.toLowerCase() === j.locality.name.toLowerCase())) {
              return prev;
            }
            return [...prev, { id: j.locality.id, name: j.locality.name }];
          });
        }
      } catch {
        // Fallback gracefully
      } finally {
        setResolvingId(null);
      }
    }

    const newTag: LocationTag = {
      id: localityId,
      name: cleanName,
      placeId: tag.placeId,
      zone: known?.zone,
    };

    updateTags([...tags, newTag]);
  }

  function clearAll(e: React.MouseEvent) {
    e.stopPropagation();
    updateTags([]);
  }

  const commaSeparated = tags.map((t) => t.name).join(", ");
  const isSelected = (name: string, id?: number) => {
    const norm = name.trim().toLowerCase();
    return tags.some(
      (t) =>
        (id != null && t.id != null && t.id === id) ||
        t.name.trim().toLowerCase() === norm
    );
  };

  return (
    <div className={`field ${className}`}>
      {label && (
        <label htmlFor={fieldId} className="flex items-center justify-between">
          <span>
            {label}
            {optional && <span className="font-normal text-muted"> (optional)</span>}
          </span>
          {tags.length > 0 && (
            <span className="text-xs font-semibold text-rose-deep">
              {tags.length} {tags.length === 1 ? "area" : "areas"} selected
            </span>
          )}
        </label>
      )}

      {/* Trigger Box: Clicking opens the centralized location search modal */}
      <div
        id={fieldId}
        role="button"
        tabIndex={0}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className="group relative flex min-h-[46px] w-full cursor-pointer flex-wrap items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-plum)]/20 bg-white px-3 py-2 text-left shadow-xs transition hover:border-[var(--color-plum)]/60 focus:border-[var(--color-plum)] focus:ring-2 focus:ring-[var(--color-plum)]/20 focus:outline-none"
      >
        {tags.length === 0 ? (
          <div className="flex w-full items-center justify-between text-sm text-muted">
            <span className="flex items-center gap-2">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-rose-deep"
                aria-hidden
              >
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span>{placeholder}</span>
            </span>
            <span className="rounded bg-blush px-2 py-0.5 text-xs font-medium text-plum">
              Search on Map
            </span>
          </div>
        ) : (
          <div className="flex w-full flex-wrap items-center gap-1.5">
            {tags.map((t, i) => (
              <span
                key={`tag-chip-${t.id ?? t.name}-${i}`}
                className="inline-flex items-center gap-1 rounded-full border border-plum/20 bg-blush/60 px-2.5 py-1 text-xs font-medium text-plum-ink shadow-2xs transition hover:bg-blush"
              >
                <span>{t.name}</span>
                <button
                  type="button"
                  onClick={(e) => removeTag(t.name, t.id, e)}
                  className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-plum-ink/60 hover:bg-plum/10 hover:text-plum-ink"
                  aria-label={`Remove ${t.name}`}
                >
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-rose-deep/40 px-2 py-1 text-xs font-medium text-rose-deep transition hover:border-rose-deep hover:bg-blush/40"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span>Add more</span>
            </button>
          </div>
        )}
      </div>

      {hint && <p className="field-hint mt-1 text-xs text-muted">{hint}</p>}

      {/* Hidden inputs to synchronize with parent forms */}
      {mode === "text" ? (
        <input
          type="hidden"
          name={name}
          value={commaSeparated}
          required={required && tags.length === 0}
        />
      ) : (
        <>
          {tags.map((t, i) =>
            t.id ? (
              <input
                key={`tag-input-${t.id}-${t.name}-${i}`}
                type="hidden"
                name={name}
                value={t.id}
              />
            ) : null
          )}
          {/* Also provide comma-separated names under {name}_names for clarity */}
          <input type="hidden" name={`${name}_names`} value={commaSeparated} />
        </>
      )}

      {/* Centralized Location Search Modal (Full Overlay) */}
      {rendered && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search and select locations"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
          className={`fixed inset-0 z-[100] flex justify-center bg-plum-ink/60 backdrop-blur-xs sm:items-center sm:p-4 ${
            closing ? "animate-backdrop-out pointer-events-none" : "animate-backdrop-in"
          }`}
        >
          <div
            className={`flex h-full w-full flex-col overflow-hidden bg-ivory shadow-2xl sm:h-auto sm:max-h-[min(880px,94vh)] sm:max-w-2xl sm:rounded-[var(--radius-lg)] border border-plum/10 ${
              closing ? "animate-sheet-down pointer-events-none" : "animate-sheet-up"
            }`}
          >
            {/* Modal Header */}
            <header className="flex items-center justify-between border-b hairline px-4 py-3.5 bg-white">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blush text-rose-deep">
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                </div>
                <div>
                  <h2 className="font-sans text-base font-semibold text-plum-ink sm:text-lg">
                    Select Areas in Hyderabad
                  </h2>
                  <p className="text-xs text-muted">
                    Search and pick multiple locations powered by Google Maps
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn btn-ghost h-9 w-9 flex-none p-0 text-plum-ink/70 hover:text-plum-ink"
                aria-label="Close dialog"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </header>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
              {/* Selected Tags Tray */}
              <div className="rounded-[var(--radius-md)] border border-plum/15 bg-white p-3.5 shadow-2xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Selected Areas ({tags.length})
                  </span>
                  {tags.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAll}
                      className="text-xs font-medium text-rose-deep hover:underline"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {tags.length === 0 ? (
                  <p className="text-xs text-muted italic">
                    No areas selected yet. Search below or tap popular areas to add them as tags.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                    {tags.map((t, i) => (
                      <span
                        key={`modal-tag-${t.id ?? t.name}-${i}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-plum/30 bg-blush px-3 py-1 text-xs font-medium text-plum-ink animate-pop-in"
                      >
                        <span>{t.name}</span>
                        <button
                          type="button"
                          onClick={(e) => removeTag(t.name, t.id, e)}
                          className="inline-flex h-4 w-4 items-center justify-center rounded-full text-plum-ink/60 hover:bg-plum/20 hover:text-plum-ink"
                          aria-label={`Remove ${t.name}`}
                        >
                          <svg
                            width="10"
                            height="10"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M18 6 6 18M6 6l12 12" />
                          </svg>
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Search Box with Google Maps Autocomplete */}
              <div>
                <label
                  htmlFor="multi-loc-search"
                  className="block text-xs font-semibold uppercase tracking-wider text-plum-ink mb-1.5"
                >
                  Search on Google Maps
                </label>
                <div className="relative">
                  <svg
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                  <input
                    ref={searchInputRef}
                    id="multi-loc-search"
                    type="search"
                    autoComplete="off"
                    enterKeyHint="search"
                    className="input pl-10 pr-9 py-2.5 text-sm"
                    placeholder="Search Hyderabad area (e.g. Kokapet, Gachibowli, Tellapur...)"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      className="absolute top-1/2 right-3 -translate-y-1/2 text-muted hover:text-plum-ink"
                      aria-label="Clear search"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>

                {searching && (
                  <p className="mt-2 text-xs text-muted flex items-center gap-1.5">
                    <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-rose-deep border-t-transparent" />
                    Searching Google Maps...
                  </p>
                )}

                {errorMsg && (
                  <p className="mt-2 text-xs text-danger" role="alert">
                    {errorMsg}
                  </p>
                )}
              </div>

              {/* Google Maps Suggestions List */}
              {query.trim().length >= 2 && suggestions.length > 0 && (
                <div className="rounded-[var(--radius-md)] border hairline bg-white overflow-hidden shadow-sm animate-fade-slide-up">
                  <div className="bg-blush/40 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Google Maps Results
                  </div>
                  <ul className="divide-y hairline max-h-56 overflow-y-auto">
                    {suggestions.map((s, i) => {
                      const selected = isSelected(s.main);
                      const isResolving = resolvingId === s.placeId;
                      return (
                        <li key={`sugg-${s.placeId}-${i}`}>
                          <button
                            type="button"
                            onClick={() => addTag({ name: s.main, placeId: s.placeId })}
                            disabled={isResolving}
                            className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition hover:bg-blush/60 ${
                              selected ? "bg-blush/30" : ""
                            }`}
                          >
                            <span className="min-w-0">
                              <span className="block font-medium text-plum-ink">
                                {s.main}
                              </span>
                              <span className="block truncate text-xs text-muted">
                                {s.secondary}
                              </span>
                            </span>
                            <span
                              className={`flex-none text-xs font-semibold px-2 py-1 rounded-full ${
                                selected
                                  ? "bg-plum text-ivory"
                                  : "bg-blush text-rose-deep hover:bg-rose-deep hover:text-white"
                              }`}
                            >
                              {selected ? "Added" : "+ Add Tag"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Popular Hyderabad Areas (Quick Select) */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-plum-ink mb-2">
                  Popular Areas in Hyderabad
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {TOP_HYDERABAD_AREAS.map((area, i) => {
                    const selected = isSelected(area);
                    return (
                      <button
                        key={`top-area-${area}-${i}`}
                        type="button"
                        onClick={() => addTag({ name: area })}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                          selected
                            ? "bg-plum text-ivory border border-plum shadow-xs"
                            : "bg-white text-plum-ink border border-plum/20 hover:border-plum hover:bg-blush/50"
                        }`}
                      >
                        {selected && (
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        )}
                        <span>{area}</span>
                        {!selected && <span className="text-muted">+</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* All Localities Grouped by Zone (if known) */}
              {knownLocalities.length > 0 && (
                <details className="group rounded-[var(--radius-md)] border border-plum/10 bg-white/70 p-3 text-xs">
                  <summary className="font-semibold text-plum-ink cursor-pointer list-none flex items-center justify-between">
                    <span>Browse all {knownLocalities.length} active service areas</span>
                    <span className="text-rose-deep group-open:rotate-180 transition-transform">▾</span>
                  </summary>
                  <div className="mt-3 flex flex-wrap gap-1.5 pt-2 border-t hairline max-h-48 overflow-y-auto">
                    {knownLocalities.map((loc, i) => {
                      const selected = isSelected(loc.name, loc.id);
                      return (
                        <button
                          key={`known-loc-${loc.id}-${loc.name}-${i}`}
                          type="button"
                          onClick={() => addTag({ id: loc.id, name: loc.name })}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs transition ${
                            selected
                              ? "bg-plum text-ivory"
                              : "bg-blush/50 text-plum-ink hover:bg-blush"
                          }`}
                        >
                          {selected && (
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          )}
                          <span>{loc.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </details>
              )}
            </div>

            {/* Modal Footer */}
            <footer className="flex items-center justify-between border-t hairline px-4 py-3 bg-white">
              <span className="text-xs font-medium text-muted">
                {tags.length} {tags.length === 1 ? "area" : "areas"} selected
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn btn-primary px-5 py-2 text-sm"
              >
                Done ({tags.length})
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
