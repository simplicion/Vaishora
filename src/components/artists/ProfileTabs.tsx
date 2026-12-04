"use client";

import { useState } from "react";

/**
 * Two tabs on an artist's public profile. Both panels are in the HTML (search engines index both);
 * only the visible one is shown. Keyboard: arrow keys switch tabs.
 */
export function ProfileTabs({
  designs,
  portfolio,
  reviews,
  designCount,
  portfolioCount,
  reviewCount,
}: {
  designs: React.ReactNode;
  portfolio: React.ReactNode;
  reviews: React.ReactNode;
  designCount: number;
  portfolioCount: number;
  reviewCount: number;
}) {
  const [tab, setTab] = useState<"designs" | "portfolio" | "reviews">(designCount || !portfolioCount ? "designs" : "portfolio");
  const tabs = [
    ["designs", "Designs"],
    ["portfolio", "Portfolio"],
    ["reviews", `Reviews (${reviewCount})`],
  ] as const;
  return (
    <section className="mt-10">
      <div
        role="tablist"
        aria-label="Artist work and reviews"
        className="grid grid-cols-3 border-b hairline"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") {
            setTab((t) => (t === "designs" ? "portfolio" : t === "portfolio" ? "reviews" : "designs"));
          } else if (e.key === "ArrowLeft") {
            setTab((t) => (t === "designs" ? "reviews" : t === "reviews" ? "portfolio" : "designs"));
          }
        }}
      >
        {tabs.map(([k, l]) => (
          <button
            key={k}
            id={`tab-${k}`}
            type="button"
            role="tab"
            aria-selected={tab === k}
            aria-controls={`panel-${k}`}
            tabIndex={tab === k ? 0 : -1}
            onClick={() => setTab(k)}
            className={`-mb-px min-h-11 whitespace-nowrap border-b-2 px-2 font-display text-sm transition-all duration-200 ease-[var(--ease-spring)] sm:min-h-12 sm:text-xl ${tab === k ? "border-plum bg-blush/50 text-plum shadow-xs" : "border-transparent text-muted hover:text-plum hover:bg-blush/20"}`}
          >
            {l}
          </button>
        ))}
      </div>
      <div id="panel-designs" role="tabpanel" aria-labelledby="tab-designs" hidden={tab !== "designs"} className="pt-5 animate-fade-slide-up">
        {designs}
      </div>
      <div id="panel-portfolio" role="tabpanel" aria-labelledby="tab-portfolio" hidden={tab !== "portfolio"} className="pt-5 animate-fade-slide-up">
        {portfolio}
      </div>
      <div id="panel-reviews" role="tabpanel" aria-labelledby="tab-reviews" hidden={tab !== "reviews"} className="pt-5 animate-fade-slide-up">
        {reviews}
      </div>
    </section>
  );
}
