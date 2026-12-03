"use client";

import { useSyncExternalStore } from "react";
import type { PlacementCode, QuoteOptions, Region } from "@/lib/pricing";

export interface BulkCartItem {
  itemId: string;
  designSlug: string;
  designName: string;
  categorySlug: string;
  categoryName: string;
  region: Region;
  basePricePaise: number;
  durationMinutes: number;
  supportedPlacements?: PlacementCode[];
  artistId: string | null;
  artistName: string | null;
  photoUrl: string | null;
  artUrl?: string | null;
  options: QuoteOptions;
  specialRequirements?: string;
  customDate?: string;
  customStartMinute?: number | null;
  addedAt: number;
}

const STORAGE_KEY = "vsh_bulk_cart_v1";
const CHANGE_EVENT = "vsh:cart-change";
export const MAX_CART_ITEMS = 12;
const MAX_ITEMS = MAX_CART_ITEMS;
const EMPTY_CART: BulkCartItem[] = [];

let cachedRaw: string | null = null;
let cachedItems: BulkCartItem[] = EMPTY_CART;

function readStorage(): BulkCartItem[] {
  if (typeof window === "undefined") return EMPTY_CART;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedItems;
    cachedRaw = raw;
    if (!raw) {
      cachedItems = EMPTY_CART;
      return cachedItems;
    }
    const parsed = JSON.parse(raw);
    cachedItems = Array.isArray(parsed) ? (parsed.slice(0, MAX_ITEMS) as BulkCartItem[]) : EMPTY_CART;
    return cachedItems;
  } catch {
    return EMPTY_CART;
  }
}

function writeStorage(items: BulkCartItem[]) {
  if (typeof window === "undefined") return;
  const trimmed = items.slice(0, MAX_ITEMS);
  const raw = JSON.stringify(trimmed);
  try {
    window.localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    /* ignore storage quota failures */
  }
  cachedRaw = raw;
  cachedItems = trimmed;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) cb();
  };
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useBulkCart(): BulkCartItem[] {
  return useSyncExternalStore(subscribe, readStorage, () => EMPTY_CART);
}

function newItemId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function addToBulkCart(
  input: Omit<BulkCartItem, "itemId" | "addedAt">,
): { ok: true; item: BulkCartItem } | { ok: false; error: string } {
  const cur = readStorage();
  if (cur.length >= MAX_ITEMS) {
    return { ok: false, error: `You can book up to ${MAX_ITEMS} designs in one order.` };
  }
  const item: BulkCartItem = {
    ...input,
    itemId: newItemId(),
    addedAt: Date.now(),
  };
  writeStorage([...cur, item]);
  return { ok: true, item };
}

export function updateBulkCartItem(itemId: string, patch: Partial<BulkCartItem>) {
  const cur = readStorage();
  writeStorage(cur.map((it) => (it.itemId === itemId ? { ...it, ...patch } : it)));
}

export function removeFromBulkCart(itemId: string) {
  const cur = readStorage();
  writeStorage(cur.filter((it) => it.itemId !== itemId));
}

/** Removes the most recently added cart entry for `designSlug`, returning true if one existed. */
export function removeLatestDesignFromBulkCart(designSlug: string): boolean {
  const cur = readStorage();
  for (let i = cur.length - 1; i >= 0; i--) {
    if (cur[i].designSlug === designSlug) {
      writeStorage([...cur.slice(0, i), ...cur.slice(i + 1)]);
      return true;
    }
  }
  return false;
}

export function clearBulkCart() {
  writeStorage(EMPTY_CART);
}
