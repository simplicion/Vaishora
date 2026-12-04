"use client";

import { useState } from "react";
import { previewArt, type StudioDesign } from "@/components/studio/types";
import { trackMetaEvent } from "@/lib/meta-pixel";
import type { QuoteOptions } from "@/lib/pricing";
import {
  MAX_CART_ITEMS,
  addToBulkCart,
  removeLatestDesignFromBulkCart,
  useBulkCart,
} from "./cart-store";

export type AddCartDesign = Pick<
  StudioDesign,
  | "slug"
  | "name"
  | "category_slug"
  | "category_name"
  | "region"
  | "base_price_paise"
  | "duration_minutes"
  | "supported_placements"
  | "artist_id"
  | "artist_name"
  | "photos"
  | "assets"
>;

export function AddToCartButton({
  design,
  options,
  specialRequirements,
  variant = "button",
  className = "",
}: {
  design: AddCartDesign;
  options?: QuoteOptions;
  specialRequirements?: string;
  variant?: "card" | "button" | "ghost";
  className?: string;
}) {
  const items = useBulkCart();
  const countInCart = items.filter((it) => it.designSlug === design.slug).length;
  const atLimit = items.length >= MAX_CART_ITEMS;
  const [feedback, setFeedback] = useState<string>("");

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(""), 1600);
  };

  const handleAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const res = addToBulkCart({
      designSlug: design.slug,
      designName: design.name,
      categorySlug: design.category_slug,
      categoryName: design.category_name,
      region: design.region,
      basePricePaise: design.base_price_paise,
      durationMinutes: design.duration_minutes,
      supportedPlacements: design.supported_placements,
      artistId: design.artist_id ?? null,
      artistName: design.artist_name ?? null,
      photoUrl: design.photos?.[0] ?? null,
      artUrl: previewArt(design as StudioDesign),
      options: options ?? { people: 1 },
      specialRequirements,
    });
    if (!res.ok) {
      showFeedback(res.error);
    } else {
      const valueInr = design.base_price_paise / 100;
      trackMetaEvent("AddToCart", {
        content_type: "product",
        content_ids: [design.slug],
        content_name: design.name,
        content_category: design.category_name,
        value: valueInr,
        currency: "INR",
        num_items: 1,
        contents: [{ id: design.slug, quantity: 1, item_price: valueInr }],
      });
    }
  };

  const handleDecrease = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    removeLatestDesignFromBulkCart(design.slug);
  };

  if (variant === "card") {
    if (countInCart > 0) {
      return (
        <div
          role="group"
          aria-label={`${design.name} quantity in cart`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className={`relative z-10 inline-flex h-9 w-full items-center justify-between overflow-hidden rounded-[var(--radius-sm)] border border-plum bg-plum text-xs font-semibold text-ivory shadow-xs ${className}`}
        >
          <button
            type="button"
            onClick={handleDecrease}
            aria-label={`Remove one ${design.name} from cart`}
            className="grid h-full w-9 place-items-center transition-colors hover:bg-plum-deep active:scale-95"
          >
            −
          </button>
          <span className="px-1 text-center tabular-nums select-none" aria-live="polite">
            {countInCart} in cart
          </span>
          <button
            type="button"
            onClick={handleAdd}
            disabled={atLimit}
            aria-label={`Add one more ${design.name} to cart`}
            title={atLimit ? `Maximum ${MAX_CART_ITEMS} designs per order` : `Add another ${design.name}`}
            className="grid h-full w-9 place-items-center transition-colors hover:bg-plum-deep active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
          >
            +
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={handleAdd}
        aria-label={`Add ${design.name} to cart`}
        title={feedback || "Add to cart"}
        className={`relative z-10 inline-flex h-9 w-full items-center justify-center gap-1 rounded-[var(--radius-sm)] border border-plum/25 bg-blush/60 px-3 text-xs font-semibold text-plum transition-colors hover:border-plum hover:bg-blush active:scale-[0.98] ${className}`}
      >
        <span>{feedback ? "Cart full" : "Add to cart"}</span>
      </button>
    );
  }

  if (countInCart > 0) {
    const isGhost = variant === "ghost";
    const displayClass = /\bhidden\b/.test(className) ? "" : "inline-flex";
    return (
      <div
        role="group"
        aria-label={`${design.name} quantity in cart`}
        title={feedback || `${countInCart} in cart`}
        className={`${displayClass} items-center overflow-hidden rounded-[var(--radius-sm)] border text-plum ${
          isGhost
            ? "min-h-[44px] border-plum/25 bg-white/80"
            : "min-h-[48px] border-plum bg-white/85"
        } ${className}`}
      >
        <button
          type="button"
          onClick={handleDecrease}
          aria-label={`Remove one ${design.name} from cart`}
          className={`grid place-items-center text-lg font-semibold text-plum transition-colors hover:bg-blush active:scale-95 ${
            isGhost ? "h-[42px] w-9" : "h-[46px] w-10"
          }`}
        >
          −
        </button>
        <span
          className="min-w-[4.75rem] px-1.5 text-center text-xs sm:text-sm font-semibold tabular-nums text-plum-ink select-none"
          aria-live="polite"
        >
          {countInCart} in cart
        </span>
        <button
          type="button"
          onClick={handleAdd}
          disabled={atLimit}
          aria-label={`Add one more ${design.name} to cart`}
          title={atLimit ? `Maximum ${MAX_CART_ITEMS} designs per order` : `Add another ${design.name}`}
          className={`grid place-items-center text-lg font-semibold text-plum transition-colors hover:bg-blush active:scale-95 disabled:opacity-40 disabled:pointer-events-none ${
            isGhost ? "h-[42px] w-9" : "h-[46px] w-10"
          }`}
        >
          +
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleAdd}
      className={`${variant === "ghost" ? "btn btn-ghost" : "btn btn-secondary"} ${className}`}
    >
      {feedback || "Add to cart"}
    </button>
  );
}
