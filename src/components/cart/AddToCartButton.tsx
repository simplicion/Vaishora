"use client";

import { useState } from "react";
import { previewArt, type StudioDesign } from "@/components/studio/types";
import type { QuoteOptions } from "@/lib/pricing";
import { addToBulkCart, useBulkCart } from "./cart-store";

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
  const [feedback, setFeedback] = useState<string>("");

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
      setFeedback(res.error);
    } else {
      setFeedback("Added");
    }
    window.setTimeout(() => setFeedback(""), 1400);
  };

  if (variant === "card") {
    return (
      <button
        type="button"
        onClick={handleAdd}
        aria-label={`Add ${design.name} to bulk booking cart`}
        title={feedback || (countInCart > 0 ? `In bulk cart (${countInCart}) — tap to add another` : "Add to bulk booking cart")}
        className={`relative z-10 inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold shadow-xs transition-all active:scale-95 ${
          countInCart > 0
            ? "border-plum bg-plum text-ivory hover:bg-plum-deep"
            : "border-plum/20 bg-white/95 text-plum backdrop-blur-xs hover:border-plum hover:bg-blush"
        } ${className}`}
      >
        {feedback === "Added" ? (
          <span>Added ✓</span>
        ) : countInCart > 0 ? (
          <span>In cart ({countInCart}) +</span>
        ) : (
          <span>+ Bulk cart</span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleAdd}
      className={`${variant === "ghost" ? "btn btn-ghost" : "btn btn-secondary"} ${className}`}
    >
      {feedback
        ? feedback === "Added"
          ? "Added to bulk cart ✓"
          : feedback
        : countInCart > 0
          ? `Add another (${countInCart} in cart)`
          : "Add to bulk cart"}
    </button>
  );
}
