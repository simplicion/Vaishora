"use client";

import Link from "next/link";
import { useState } from "react";
import { Drawer } from "@/components/ui/Drawer";
import { HandIllustration } from "@/components/hand/HandIllustration";
import { formatPaise } from "@/lib/money";
import { clearBulkCart, removeFromBulkCart, useBulkCart } from "./cart-store";

export function CartDrawerButton() {
  const items = useBulkCart();
  const [open, setOpen] = useState(false);

  const uniqueArtists = new Set(items.map((it) => it.artistName || "VAISHORA Studio")).size;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Open bulk booking cart (${items.length} ${items.length === 1 ? "design" : "designs"})`}
        className="btn btn-ghost btn-sm relative inline-flex h-11 items-center gap-1.5 px-2.5 text-plum"
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
          <path d="M3 6h18" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>
        <span className="hidden lg:inline text-sm font-medium">Cart</span>
        {items.length > 0 && (
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-plum px-1 text-[11px] font-bold leading-none text-ivory">
            {items.length}
          </span>
        )}
      </button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Bulk booking cart"
        subtitle={
          items.length
            ? `${items.length} ${items.length === 1 ? "design" : "designs"} selected${uniqueArtists > 1 ? ` across ${uniqueArtists} artists` : ""}`
            : "Select multiple designs to book together"
        }
        maxWidth="lg"
      >
        {items.length === 0 ? (
          <div className="py-10 text-center space-y-4">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-blush text-plum">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
            </div>
            <p className="font-display text-2xl text-plum">Your bulk cart is empty</p>
            <p className="mx-auto max-w-xs text-sm text-muted">
              Tap <strong>+ Bulk cart</strong> on any design card — even from different artists — to customize and check out everything in one booking.
            </p>
            <Link
              href="/designs"
              onClick={() => setOpen(false)}
              className="btn btn-primary w-full"
            >
              Browse designs
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <ul className="space-y-3">
              {items.map((it) => (
                <li key={it.itemId} className="card flex items-center gap-3 p-3">
                  <div className="h-16 w-16 flex-none overflow-hidden rounded-[var(--radius-sm)] bg-blush/70">
                    {it.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={it.photoUrl} alt={it.designName} className="h-full w-full object-cover" />
                    ) : (
                      <HandIllustration side={it.region === "feet" ? "feet" : it.region === "back" ? "back" : "palm"} art={it.artUrl ?? null} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-rose-deep truncate">
                      {it.categoryName}
                      {it.artistName ? ` · by ${it.artistName}` : " · VAISHORA Studio"}
                    </p>
                    <Link
                      href={`/designs/${it.designSlug}`}
                      onClick={() => setOpen(false)}
                      className="block truncate font-display text-xl text-plum hover:underline"
                    >
                      {it.designName}
                    </Link>
                    <p className="text-xs text-muted">
                      From {formatPaise(it.basePricePaise)}
                      {it.options.people && it.options.people > 1 ? ` · ${it.options.people} people` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromBulkCart(it.itemId)}
                    aria-label={`Remove ${it.designName} from cart`}
                    className="grid h-9 w-9 flex-none place-items-center rounded-full text-muted transition-colors hover:bg-blush hover:text-danger"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>

            <div className="border-t hairline pt-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Customize placements &amp; times together at checkout</span>
                <button
                  type="button"
                  onClick={clearBulkCart}
                  className="font-semibold text-danger hover:underline"
                >
                  Clear all
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  href="/designs"
                  onClick={() => setOpen(false)}
                  className="btn btn-secondary min-h-11 w-full text-sm"
                >
                  + Add designs
                </Link>
                <Link
                  href="/book/cart"
                  onClick={() => setOpen(false)}
                  className="btn btn-primary min-h-11 w-full text-sm"
                >
                  Bulk checkout ({items.length})
                </Link>
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </>
  );
}
