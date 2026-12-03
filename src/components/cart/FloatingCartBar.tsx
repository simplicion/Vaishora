"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { useBulkCart } from "./cart-store";

function FloatingCartInner() {
  const pathname = usePathname() ?? "/";
  const items = useBulkCart();

  if (!items.length) return null;
  if (pathname.startsWith("/book") || pathname.startsWith("/artist-portal") || pathname.startsWith("/admin")) {
    return null;
  }

  return (
    <div
      className="fixed inset-x-0 z-30 flex justify-center px-4 pointer-events-none md:inset-x-auto md:right-6 md:bottom-6"
      style={{ bottom: "calc(var(--tabbar-h) + 12px)" }}
    >
      <Link
        href="/book/cart"
        className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-full bg-plum px-4 py-2.5 text-ivory shadow-lift transition-transform hover:-translate-y-0.5 active:scale-[0.99] md:w-auto md:min-w-72"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-gold text-xs font-bold text-plum-ink">
            {items.length}
          </span>
          <span className="truncate text-sm font-semibold">
            {items.length === 1 ? "1 design in bulk cart" : `${items.length} designs in bulk cart`}
          </span>
        </span>
        <span className="flex-none text-xs font-semibold text-gold whitespace-nowrap">
          Checkout together →
        </span>
      </Link>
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
