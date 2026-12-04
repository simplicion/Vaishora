export const META_PIXEL_ID = "2414315859313049";

type FbqFn = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[];
  push?: FbqFn;
  loaded?: boolean;
  version?: string;
};

declare global {
  interface Window {
    fbq?: FbqFn;
    _fbq?: FbqFn;
  }
}

export type MetaStandardEvent =
  | "PageView"
  | "ViewContent"
  | "Search"
  | "AddToCart"
  | "InitiateCheckout"
  | "AddPaymentInfo"
  | "Purchase"
  | "Lead"
  | "CompleteRegistration";

export interface MetaEventParams {
  content_name?: string;
  content_category?: string;
  content_ids?: string[];
  content_type?: "product" | "product_group";
  contents?: Array<{ id: string; quantity: number; item_price?: number }>;
  num_items?: number;
  value?: number;
  currency?: string;
  search_string?: string;
  order_id?: string;
  status?: string;
}

export function trackMetaEvent(
  event: MetaStandardEvent,
  params?: MetaEventParams,
  eventId?: string,
): void {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;
  try {
    if (eventId) {
      window.fbq("track", event, params ?? {}, { eventID: eventId });
    } else if (params) {
      window.fbq("track", event, params);
    } else {
      window.fbq("track", event);
    }
  } catch {
    /* ignore pixel errors */
  }
}

/** Fires a Purchase event at most once per order code in this browser session. */
export function trackMetaPurchaseOnce(orderCode: string, params: MetaEventParams): void {
  if (typeof window === "undefined") return;
  const key = `vsh_meta_purchase_${orderCode}`;
  try {
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
  } catch {
    /* ignore storage errors */
  }
  trackMetaEvent("Purchase", { ...params, order_id: orderCode }, `purchase_${orderCode}`);
}
