import Link from "next/link";
import { AddToCartButton } from "@/components/cart/AddToCartButton";
import { HandIllustration } from "@/components/hand/HandIllustration";
import { formatPaise } from "@/lib/money";
import { getProximityToAreas } from "@/lib/geo";
import { previewArt, previewSide, StudioDesign } from "./types";
import { placementShortLabel } from "@/lib/pricing";

/** Grid card used in "Popular designs" and the catalogue. The whole card is one tap target. */
export function DesignCard({
  design,
  userLocality = null,
  userCoord = null,
  startingPricePaise,
  priority = false,
  showAddToCart = true,
}: {
  design: StudioDesign;
  userLocality?: string | null;
  userCoord?: { lat: number; lng: number } | null;
  startingPricePaise?: number;
  priority?: boolean;
  showAddToCart?: boolean;
}) {
  const unavailable = design.status === "unavailable";
  const displayPricePaise = startingPricePaise ?? design.base_price_paise;
  const art = previewArt(design);
  const coverPhoto = design.photos?.[0] ?? (!art ? (design.assets?.palm_photo ?? design.assets?.back_photo ?? null) : null);

  // Calculate distance & serving status if customer location is active
  const hasUserLocation = !!(userLocality || userCoord);
  const isPlatformDesign = !design.artist_name;
  const hasServiceAreas = !!(design.localities && design.localities.length > 0);
  const prox = hasUserLocation && !isPlatformDesign && hasServiceAreas
    ? getProximityToAreas(userLocality, userCoord, design.localities || [], design.service_locations || [])
    : null;

  return (
    <article className="group card card-interactive relative flex flex-col overflow-hidden has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-plum has-[a:focus-visible]:ring-offset-2">
      <div className="relative overflow-hidden bg-blush/60">
        {coverPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverPhoto}
            alt={`${design.name} — ${design.category_name} mehendi design`}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            className="aspect-[4/5] w-full object-cover transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:scale-[1.03]"
          />
        ) : (
          <HandIllustration
            side={previewSide(design)}
            art={art}
            className="mx-auto w-[86%] transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:scale-[1.03]"
          />
        )}

        {/* Location / Proximity floating pill */}
        {hasUserLocation ? (
          <div className="absolute top-2 left-2 z-10">
            {isPlatformDesign ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-plum shadow-xs backdrop-blur-xs">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>Across Hyderabad</span>
              </span>
            ) : prox?.exactMatch ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>Serves your area</span>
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
          ) : null}
        </div>

        <h3 className="text-[1.2rem] leading-tight sm:text-[1.45rem] break-words">
          <Link href={`/designs/${design.slug}`} prefetch={true} className="stretched-link focus-visible:outline-none">
            {design.name}
          </Link>
        </h3>

        {!hasUserLocation && design.localities && design.localities.length > 0 && (
          <div className="flex items-center text-[0.8125rem] text-muted sm:text-sm">
            <span className="inline-flex items-center gap-1 truncate text-xs text-muted" title={design.localities.join(", ")}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-muted flex-none" aria-hidden>
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
                <circle cx="12" cy="9" r="2.5" />
              </svg>
              <span className="truncate">{design.localities[0]}{design.localities.length > 1 ? ` +${design.localities.length - 1}` : ""}</span>
            </span>
          </div>
        )}

        {design.supported_placements && design.supported_placements.length > 0 && (
          <p className="mt-0.5 truncate text-[11px] text-muted">
            {design.supported_placements.slice(0, 3).map(placementShortLabel).join(" · ")}
            {design.supported_placements.length > 3 ? ` +${design.supported_placements.length - 3}` : ""}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-1 pt-2 sm:pt-3">
          <p>
            <span className="block text-xs text-muted">{design.pricing_mode === "custom" ? "Package price" : "Starting from"}</span>
            <span className="text-lg font-semibold text-plum">{formatPaise(displayPricePaise)}</span>
          </p>
          {unavailable ? (
            <span className="text-xs text-muted sm:text-sm">Currently unavailable</span>
          ) : null}
        </div>
        {showAddToCart && !unavailable && !(design.artist_id && design.artist_is_published === false) ? (
          <div className="relative z-10 mt-2.5 sm:mt-3">
            <AddToCartButton design={design} variant="card" className="w-full justify-center" />
          </div>
        ) : null}
      </div>
    </article>
  );
}
