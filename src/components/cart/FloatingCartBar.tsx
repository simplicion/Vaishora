"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { useBulkCart } from "./cart-store";

function FloatingCartInner() {
  const pathname = usePathname() ?? "/";
  const items = useBulkCart();
  const cartKey = items.map((i) => i.itemId).join(",");
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  if (!items.length || dismissedKey === cartKey) return null;
  if (pathname.startsWith("/book") || pathname.startsWith("/artist-portal") || pathname.startsWith("/admin")) {
    return null;
  }

  return (
    <div
      className="fixed inset-x-0 z-30 flex justify-center px-4 pointer-events-none md:inset-x-auto md:right-6 md:bottom-6"
      style={{ bottom: "calc(var(--tabbar-h) + 12px)" }}
    >
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-full bg-plum pl-4 pr-2 py-2 text-ivory shadow-lift transition-transform hover:-translate-y-0.5 md:w-auto md:min-w-72">
        <Link
          href="/book/cart"
          className="flex min-w-0 flex-1 items-center justify-between gap-3 py-0.5 active:scale-[0.99]"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-gold text-xs font-bold text-plum-ink">
              {items.length}
            </span>
            <span className="truncate text-sm font-semibold">
              {items.length === 1 ? "1 design in cart" : `${items.length} designs in cart`}
            </span>
          </span>
          <span className="flex-none text-xs font-semibold text-gold whitespace-nowrap">
            Checkout together →
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setDismissedKey(cartKey)}
          aria-label="Dismiss cart bar"
          title="Dismiss"
          className="grid h-7 w-7 flex-none place-items-center rounded-full text-ivory/75 transition-colors hover:bg-white/15 hover:text-ivory active:scale-95"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export function FloatingCartBar() {
  return (
    <Suspense fallback={null}>
      <FloatingCartInner />
    </Suspense>
  );
}
