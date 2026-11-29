import Link from "next/link";
import { HandIllustration } from "@/components/hand/HandIllustration";
import { formatPaise } from "@/lib/money";
import { formatDuration } from "@/lib/time";
import { getProximityToAreas } from "@/lib/geo";
import { previewArt, previewSide, StudioDesign } from "./types";

/** Grid card used in "Popular designs" and the catalogue. The whole card is one tap target. */
export function DesignCard({
  design,
  userLocality = null,
  userCoord = null,
  priority = false,
}: {
  design: StudioDesign;
  userLocality?: string | null;
  userCoord?: { lat: number; lng: number } | null;
  priority?: boolean;
}) {
  void priority;
  const unavailable = design.status === "unavailable";

  // Calculate distance & serving status if customer location is active
  const hasUserLocation = !!(userLocality || userCoord);
  const isPlatformDesign = !design.artist_name || !design.localities?.length;
  const prox = hasUserLocation && !isPlatformDesign
    ? getProximityToAreas(userLocality, userCoord, design.localities || [], design.service_locations || [])
    : null;

  return (
    <article className="group card card-interactive relative flex flex-col overflow-hidden has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-plum has-[a:focus-visible]:ring-offset-2">
      <div className="relative overflow-hidden bg-blush/60">
        {design.photos?.length ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={design.photos[0]}
            alt={`${design.name} — ${design.category_name} mehndi design`}
            loading="lazy"
            decoding="async"
            className="aspect-[4/5] w-full object-cover transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:scale-[1.03]"
          />
        ) : (
          <HandIllustration
            side={previewSide(design)}
            art={previewArt(design)}
            className="mx-auto w-[86%] transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:scale-[1.03]"
          />
        )}

        {/* Location / Proximity floating pill */}
        {hasUserLocation ? (
          <div className="absolute top-2 left-2 z-10">
            {isPlatformDesign ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-plum shadow-xs backdrop-blur-xs">
                ✓ Across Hyderabad
              </span>
            ) : prox?.exactMatch ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                ✓ Serves your area
              </span>
            ) : prox?.minKm != null ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-plum-ink shadow-xs backdrop-blur-xs">
                ~{prox.minKm} km · {prox.nearestArea}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col min-w-0 gap-0.5 p-3 sm:gap-1 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-rose-deep truncate">
            {design.category_name}
            {design.artist_name ? <span className="font-normal text-muted"> · by {design.artist_name}</span> : null}
          </p>
          {design.artist_is_published === false ? (
            <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800 flex-none">
              Paused
            </span>
          ) : design.complexity ? (
            <span className="text-[10px] uppercase tracking-wider font-semibold text-muted flex-none">
              {design.complexity}
            </span>
          ) : null}
        </div>

        <h3 className="text-[1.2rem] leading-tight sm:text-[1.45rem] break-words">
          <Link href={`/designs/${design.slug}`} className="stretched-link focus-visible:outline-none">
            {design.name}
          </Link>
        </h3>

        <div className="flex items-center justify-between text-[0.8125rem] text-muted sm:text-sm">
          <span>{formatDuration(design.duration_minutes)} per hand</span>
          {!hasUserLocation && design.localities && design.localities.length > 0 && (
            <span className="truncate max-w-[120px] text-xs text-muted" title={design.localities.join(", ")}>
              📍 {design.localities[0]}{design.localities.length > 1 ? ` +${design.localities.length - 1}` : ""}
            </span>
          )}
        </div>

        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-1 pt-2 sm:pt-3">
          <p>
            <span className="block text-xs text-muted">One hand, as shown</span>
            <span className="text-lg font-semibold text-plum">{formatPaise(design.base_price_paise)}</span>
          </p>
          {unavailable ? (
            <span className="text-xs text-muted sm:text-sm">Currently unavailable</span>
          ) : (
            <span aria-hidden className="btn btn-secondary btn-sm hidden sm:inline-flex">
              View design
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
