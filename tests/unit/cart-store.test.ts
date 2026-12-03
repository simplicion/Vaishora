import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_CART_ITEMS,
  addToBulkCart,
  clearBulkCart,
  removeLatestDesignFromBulkCart,
} from "@/components/cart/cart-store";

function installMockWindow() {
  const store = new Map<string, string>();
  const listeners = new Map<string, Set<EventListener>>();

  const mockWindow = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
    addEventListener: (type: string, fn: EventListener) => {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: EventListener) => {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent: (ev: Event) => {
      listeners.get(ev.type)?.forEach((fn) => fn(ev));
      return true;
    },
  };

  vi.stubGlobal("window", mockWindow);
  return store;
}

const sampleInput = (slug: string) => ({
  designSlug: slug,
  designName: `Design ${slug}`,
  categorySlug: "arabic",
  categoryName: "Arabic",
  region: "palm" as const,
  basePricePaise: 150_000,
  durationMinutes: 60,
  artistId: null,
  artistName: null,
  photoUrl: null,
  artUrl: null,
  options: { people: 1 },
});

describe("cart-store quantity helpers", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installMockWindow();
    clearBulkCart();
  });

  it("increments and removes the most recent matching design item", () => {
    const first = addToBulkCart(sampleInput("royal-bridal"));
    const other = addToBulkCart(sampleInput("minimal-rose"));
    const second = addToBulkCart(sampleInput("royal-bridal"));

    expect(first.ok && other.ok && second.ok).toBe(true);
    if (!first.ok || !other.ok || !second.ok) return;

    const removed = removeLatestDesignFromBulkCart("royal-bridal");
    expect(removed).toBe(true);

    const saved = JSON.parse(store.get("vsh_bulk_cart_v1") ?? "[]") as Array<{ itemId: string }>;
    expect(saved.map((it) => it.itemId)).toEqual([first.item.itemId, other.item.itemId]);

    expect(removeLatestDesignFromBulkCart("non-existent")).toBe(false);
  });

  it("enforces MAX_CART_ITEMS with non-bulk copy", () => {
    for (let i = 0; i < MAX_CART_ITEMS; i++) {
      expect(addToBulkCart(sampleInput(`design-${i}`)).ok).toBe(true);
    }
    const overflow = addToBulkCart(sampleInput("extra"));
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) {
      expect(overflow.error.toLowerCase()).not.toContain("bulk");
    }
  });
});
