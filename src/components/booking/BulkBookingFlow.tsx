"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AddressBook } from "@/components/address/AddressBook";
import { addressText, type PickedAddress } from "@/components/address/AddressPicker";
import { clearBulkCart, removeFromBulkCart, updateBulkCartItem, useBulkCart, type BulkCartItem } from "@/components/cart/cart-store";
import { HandIllustration } from "@/components/hand/HandIllustration";
import { previewArt, previewSide, type StudioDesign } from "@/components/studio/types";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { formatPaise } from "@/lib/money";
import { preloadRazorpay, startBookingCheckout } from "@/lib/payments/razorpay-checkout";

type BulkPaymentPhase = "idle" | "creating" | "opening" | "verifying";
import {
  FULL_PAYMENT_DISCOUNT_PERCENT,
  PLACEMENT_META,
  activeRatesForDesign,
  allowedSides,
  computeQuote,
  defaultSelectionsForDesign,
  placementShortLabel,
  type CategoryBundleRule,
  type CategoryPlacementRate,
  type PaymentMode,
  type PlacementCode,
  type PricingRule,
  type Quote,
  type QuoteOptions,
  type QuoteSelection,
} from "@/lib/pricing";
import { addDays, formatDuration, formatIstDateString, formatMinutes, istDateString } from "@/lib/time";
import type { Locality } from "@/server/catalog";
import type { BusinessSettings } from "@/server/settings";
import { CustomerLite, QuickProfile, SignInCard } from "./CheckoutAccount";

export type BulkDesignData = StudioDesign & {
  localities: string[];
  includes?: string;
};

interface SlotItem {
  start_minute: number;
  starts_at: string;
  ends_at: string;
  available: boolean;
  reason?: "past" | "booked" | "no_artist" | "same_artist";
}

interface BulkSlotsResponse {
  date: string;
  sameArtistConflict: boolean;
  sharedSlots: SlotItem[];
  itemSlots: Record<string, SlotItem[]>;
}

interface BulkQuoteResponse {
  items: Array<{
    itemId: string;
    design: {
      slug: string;
      name: string;
      region: string;
      category_name: string;
      artist_id: string | null;
      artist_name: string | null;
    };
    quote: Quote;
  }>;
  subtotal_paise: number;
  discount_paise: number;
  fee_paise: number;
  tax_paise: number;
  total_paise: number;
  advance_paise: number;
  balance_paise: number;
  total_duration_minutes: number;
  coupon: Quote["coupon"] | null;
}

const DRAFT_STORAGE_KEY = "vsh_bulk_checkout_draft_v1";
const STEPS = ["1. Customize designs", "2. Address & time", "3. Confirm & pay"];
const SIDE_LABELS: Record<string, string> = { front: "Front", back: "Back", both: "Front & Back" };

function isFeetPlacement(r: CategoryPlacementRate): boolean {
  const group = r.tier_group ?? PLACEMENT_META[r.placement_code]?.group;
  return group === "feet" || group === "half_leg" || r.placement_code === "bridal_full_feet";
}

const HAND_SIDE_PAIRS: Partial<Record<PlacementCode, { front: PlacementCode; back: PlacementCode }>> = {
  front_palm: { front: "front_palm", back: "back_palm" },
  back_palm: { front: "front_palm", back: "back_palm" },
  front_wrist: { front: "front_wrist", back: "back_wrist" },
  back_wrist: { front: "front_wrist", back: "back_wrist" },
  front_arm: { front: "front_arm", back: "back_arm" },
  back_arm: { front: "front_arm", back: "back_arm" },
};

function getSelectedGroup(
  selections: QuoteSelection[],
  rates: CategoryPlacementRate[],
  feet: boolean,
): { rate: CategoryPlacementRate; quantity: number } | null {
  const byCode = new Map(rates.map((r) => [r.placement_code, r]));
  for (const s of selections) {
    const rate = byCode.get(s.placement);
    if (!rate) continue;
    if (isFeetPlacement(rate) === feet) {
      return { rate, quantity: s.quantity };
    }
  }
  return null;
}

function summaryChipsForItem(item: BulkCartItem, design: BulkDesignData | undefined, rates: CategoryPlacementRate[]): string {
  const people = item.options.people ?? 1;
  const peopleStr = `${people} ${people === 1 ? "person" : "people"}`;
  if (!design) return peopleStr;
  const designRates = activeRatesForDesign(design, rates);
  if (designRates.length > 0) {
    const sels = item.options.selections?.length ? item.options.selections : defaultSelectionsForDesign(design, rates);
    const byCode = new Map(designRates.map((r) => [r.placement_code, r]));
    const parts = sels.map((s) => {
      const rate = byCode.get(s.placement);
      const label = rate?.label || placementShortLabel(s.placement);
      if (rate?.unit_mode === "pair_package") return label;
      return `${label} × ${s.quantity}`;
    });
    return [...parts, peopleStr].join(" · ");
  }
  const h = item.options.hands ?? 1;
  const side = item.options.side ?? allowedSides(design.region)[0] ?? "front";
  const cov = item.options.coverage ?? "moderate";
  return `${h} ${h === 1 ? "hand" : "hands"} · ${SIDE_LABELS[side] ?? side} · ${cov} · ${peopleStr}`;
}

export function BulkBookingFlow({
  designs,
  rules,
  placementRates,
  bundleRules,
  settings,
  googleEnabled,
}: {
  designs: BulkDesignData[];
  rules: PricingRule[];
  placementRates: CategoryPlacementRate[];
  bundleRules: CategoryBundleRule[];
  localities: Locality[];
  settings: BusinessSettings;
  googleEnabled: boolean;
}) {
  const router = useRouter();
  const cartItems = useBulkCart();

  const designsBySlug = useMemo(() => new Map(designs.map((d) => [d.slug, d])), [designs]);

  const today = useMemo(() => istDateString(), []);
  const maxDate = useMemo(() => addDays(today, settings.booking_window_days), [today, settings.booking_window_days]);
  const quickDates = useMemo(() => {
    const res: Array<{ date: string; label: string }> = [];
    for (let i = 0; i <= Math.min(5, settings.booking_window_days); i++) {
      const d = addDays(today, i);
      res.push({
        date: d,
        label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : formatIstDateString(d, false),
      });
    }
    return res;
  }, [today, settings.booking_window_days]);

  const [step, setStep] = useState(0);
  const [address, setAddress] = useState<PickedAddress | null>(null);
  const [date, setDate] = useState<string>(() => addDays(istDateString(), 1));
  const [timeMode, setTimeMode] = useState<"shared" | "separate">("shared");
  const [sharedMinute, setSharedMinute] = useState<number | null>(null);
  const [itemSchedules, setItemSchedules] = useState<Record<string, { date: string; startMinute: number | null }>>({});
  const [slotsData, setSlotsData] = useState<BulkSlotsResponse | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState("");
  const [customDateSlots, setCustomDateSlots] = useState<Record<string, SlotItem[]>>({});
  const [customDateLoading, setCustomDateLoading] = useState<Record<string, boolean>>({});

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("advance");
  const [serverQuote, setServerQuote] = useState<BulkQuoteResponse | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");

  const [customer, setCustomer] = useState<CustomerLite | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [authUrlError, setAuthUrlError] = useState("");
  const [acceptPolicy, setAcceptPolicy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [paymentPhase, setPaymentPhase] = useState<BulkPaymentPhase>("idle");
  const [createdOrder, setCreatedOrder] = useState<{ groupToken: string; groupCode?: string } | null>(null);

  const handRules = useMemo(() => rules.filter((r) => r.active && r.group_code === "hands"), [rules]);
  const sideRules = useMemo(() => rules.filter((r) => r.active && r.group_code === "side"), [rules]);
  const coverageRules = useMemo(() => rules.filter((r) => r.active && r.group_code === "coverage"), [rules]);

  const idemKey = useRef("");
  const quoteSeq = useRef(0);
  const slotsSeq = useRef(0);
  const draftRestored = useRef(false);

  useEffect(() => {
    if (step >= 1) preloadRazorpay();
  }, [step]);

  // Restore saved checkout draft after Google OAuth redirect & check auth error param.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    if (err) setAuthUrlError(err);

    if (!draftRestored.current) {
      draftRestored.current = true;
      try {
        const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            step?: number;
            address?: PickedAddress | null;
            date?: string;
            timeMode?: "shared" | "separate";
            sharedMinute?: number | null;
            itemSchedules?: Record<string, { date: string; startMinute: number | null }>;
            couponInput?: string;
            appliedCoupon?: string;
            acceptPolicy?: boolean;
          };
          if (typeof parsed.step === "number" && parsed.step >= 0 && parsed.step <= 2) setStep(parsed.step);
          if (parsed.address) setAddress(parsed.address);
          if (parsed.date && parsed.date >= today && parsed.date <= maxDate) setDate(parsed.date);
          if (parsed.timeMode === "shared" || parsed.timeMode === "separate") setTimeMode(parsed.timeMode);
          if (typeof parsed.sharedMinute === "number") setSharedMinute(parsed.sharedMinute);
          if (parsed.itemSchedules) setItemSchedules(parsed.itemSchedules);
          if (typeof parsed.couponInput === "string") setCouponInput(parsed.couponInput);
          if (typeof parsed.appliedCoupon === "string") setAppliedCoupon(parsed.appliedCoupon);
          if (typeof parsed.acceptPolicy === "boolean") setAcceptPolicy(parsed.acceptPolicy);
          window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        }
      } catch {
        /* ignore malformed draft */
      }
    }
  }, [today, maxDate]);

  // Load current customer account.
  useEffect(() => {
    let live = true;
    fetch("/api/account", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : {}))
      .then((j: { customer?: CustomerLite | null }) => {
        if (live && j.customer) setCustomer(j.customer);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const saveDraft = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          step,
          address,
          date,
          timeMode,
          sharedMinute,
          itemSchedules,
          couponInput,
          appliedCoupon,
          acceptPolicy,
        }),
      );
    } catch {
      /* ignore */
    }
  }, [step, address, date, timeMode, sharedMinute, itemSchedules, couponInput, appliedCoupon, acceptPolicy]);

  // Check if any item in the cart is unavailable in live catalog.
  const validItems = useMemo(
    () =>
      cartItems.filter((it) => {
        const d = designsBySlug.get(it.designSlug);
        return !!d && d.status === "active" && (!d.artist_id || d.artist_is_published !== false);
      }),
    [cartItems, designsBySlug],
  );
  const hasUnavailableItems = validItems.length !== cartItems.length;

  // Optimistic client quote per item & group summary while server quote fetches.
  const optimisticQuotes = useMemo(() => {
    const map = new Map<string, Quote>();
    let subtotal = 0;
    let totalDuration = 0;
    for (const item of validItems) {
      const d = designsBySlug.get(item.designSlug);
      if (!d) continue;
      try {
        const q = computeQuote(d, rules, settings, item.options, undefined, undefined, {
          rates: placementRates,
          bundles: bundleRules,
        });
        map.set(item.itemId, q);
        subtotal += q.subtotal_paise - 0;
        totalDuration += q.duration_minutes;
      } catch {
        /* fallback when invalid options */
      }
    }
    return { map, subtotal, totalDuration };
  }, [validItems, designsBySlug, rules, settings, placementRates, bundleRules]);

  // Fetch authoritative server quote whenever items or appliedCoupon change.
  useEffect(() => {
    if (!validItems.length || hasUnavailableItems) {
      setServerQuote(null);
      return;
    }
    const seq = ++quoteSeq.current;
    setQuoteLoading(true);
    setQuoteError("");
    const timer = window.setTimeout(() => {
      fetch("/api/quote/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: validItems.map((it) => ({
            itemId: it.itemId,
            designSlug: it.designSlug,
            options: it.options,
          })),
          paymentMode,
          ...(appliedCoupon ? { couponCode: appliedCoupon } : {}),
        }),
      })
        .then(async (r) => {
          const json = await r.json();
          if (!r.ok) throw new Error(json.error ?? "Could not calculate quote");
          return json as BulkQuoteResponse;
        })
        .then((q) => {
          if (seq !== quoteSeq.current) return;
          setServerQuote(q);
          setQuoteLoading(false);
        })
        .catch((e: Error) => {
          if (seq !== quoteSeq.current) return;
          setQuoteError(e.message);
          setQuoteLoading(false);
        });
    }, 120);

    return () => window.clearTimeout(timer);
  }, [validItems, hasUnavailableItems, appliedCoupon, paymentMode]);

  const quoteByItemId = useMemo(() => {
    const m = new Map<string, Quote>();
    if (serverQuote) {
      for (const it of serverQuote.items) m.set(it.itemId, it.quote);
    }
    return m;
  }, [serverQuote]);

  // Fetch bulk availability whenever address locality, date, or validItems change.
  const loadBulkSlots = useCallback(
    async (localityId: number, targetDate: string) => {
      if (!validItems.length || hasUnavailableItems) return;
      const seq = ++slotsSeq.current;
      setSlotsLoading(true);
      setSlotsError("");
      try {
        const res = await fetch("/api/slots/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: validItems.map((it) => ({
              itemId: it.itemId,
              designSlug: it.designSlug,
              options: it.options,
            })),
            localityId,
            date: targetDate,
          }),
        });
        const json = await res.json();
        if (seq !== slotsSeq.current) return;
        if (!res.ok) throw new Error(json.error ?? "Could not check availability");
        const data = json as BulkSlotsResponse;
        setSlotsData(data);
        if (data.sameArtistConflict) {
          setTimeMode("separate");
        }
        // Clear sharedMinute if no longer available on the refreshed day.
        setSharedMinute((prev) =>
          prev !== null && data.sharedSlots.some((s) => s.start_minute === prev && s.available) ? prev : null,
        );
      } catch (e) {
        if (seq !== slotsSeq.current) return;
        setSlotsError((e as Error).message);
      } finally {
        if (seq === slotsSeq.current) setSlotsLoading(false);
      }
    },
    [validItems, hasUnavailableItems],
  );

  useEffect(() => {
    if (address?.locality_id && validItems.length && !hasUnavailableItems) {
      void loadBulkSlots(address.locality_id, date);
    }
  }, [address?.locality_id, date, validItems, hasUnavailableItems, loadBulkSlots]);

  const fetchSlotsForItemDate = useCallback(
    async (item: BulkCartItem, targetDate: string) => {
      if (!address?.locality_id) return;
      const cacheKey = `${item.itemId}:${targetDate}`;
      setCustomDateLoading((p) => ({ ...p, [cacheKey]: true }));
      try {
        const res = await fetch("/api/slots/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: [{ itemId: item.itemId, designSlug: item.designSlug, options: item.options }],
            localityId: address.locality_id,
            date: targetDate,
          }),
        });
        const json = await res.json();
        if (res.ok && json.itemSlots?.[item.itemId]) {
          setCustomDateSlots((p) => ({ ...p, [cacheKey]: json.itemSlots[item.itemId] as SlotItem[] }));
        }
      } catch {
        /* ignore */
      } finally {
        setCustomDateLoading((p) => ({ ...p, [cacheKey]: false }));
      }
    },
    [address?.locality_id],
  );

  // Detect same-artist overlap when separate schedules are picked on the same date.
  const sameArtistOverlapError = useMemo(() => {
    if (timeMode !== "separate") return "";
    const byArtistDate = new Map<string, Array<{ name: string; start: number; end: number }>>();
    for (const it of validItems) {
      const d = designsBySlug.get(it.designSlug);
      if (!d?.artist_id) continue;
      const sched = itemSchedules[it.itemId];
      const itemDate = sched?.date || date;
      const start = sched?.startMinute ?? null;
      if (start === null) continue;
      const dur = quoteByItemId.get(it.itemId)?.duration_minutes ?? optimisticQuotes.map.get(it.itemId)?.duration_minutes ?? d.duration_minutes;
      const key = `${d.artist_id}:${itemDate}`;
      const list = byArtistDate.get(key) ?? [];
      for (const prev of list) {
        if (start < prev.end + settings.buffer_minutes && prev.start < start + dur + settings.buffer_minutes) {
          return `${d.artist_name ?? "The same artist"} cannot take "${prev.name}" and "${d.name}" overlapping on ${formatIstDateString(itemDate)} (needs ${settings.buffer_minutes} min gap).`;
        }
      }
      list.push({ name: d.name, start, end: start + dur });
      byArtistDate.set(key, list);
    }
    return "";
  }, [timeMode, validItems, designsBySlug, itemSchedules, date, quoteByItemId, optimisticQuotes.map, settings.buffer_minutes]);

  // Auto-schedule sequential non-overlapping slots for separate mode.
  const autoPickSequential = useCallback(() => {
    if (!slotsData) return;
    const next: Record<string, { date: string; startMinute: number | null }> = { ...itemSchedules };
    const busyByArtist = new Map<string, Array<{ start: number; end: number }>>();

    for (const it of validItems) {
      const d = designsBySlug.get(it.designSlug);
      const dur = quoteByItemId.get(it.itemId)?.duration_minutes ?? optimisticQuotes.map.get(it.itemId)?.duration_minutes ?? d?.duration_minutes ?? 90;
      const slots = slotsData.itemSlots[it.itemId] ?? [];
      const artistId = d?.artist_id ?? null;

      let chosenStart: number | null = null;
      for (const s of slots) {
        if (!s.available) continue;
        if (!artistId) {
          chosenStart = s.start_minute;
          break;
        }
        const artistBusy = busyByArtist.get(artistId) ?? [];
        const clashes = artistBusy.some(
          (b) => s.start_minute < b.end + settings.buffer_minutes && b.start < s.start_minute + dur + settings.buffer_minutes,
        );
        if (!clashes) {
          chosenStart = s.start_minute;
          artistBusy.push({ start: s.start_minute, end: s.start_minute + dur });
          busyByArtist.set(artistId, artistBusy);
          break;
        }
      }
      next[it.itemId] = { date, startMinute: chosenStart };
    }
    setItemSchedules(next);
    setErrors((e) => ({ ...e, slot: "" }));
  }, [slotsData, itemSchedules, validItems, designsBySlug, quoteByItemId, optimisticQuotes.map, date, settings.buffer_minutes]);

  const updateItemOptions = useCallback((itemId: string, nextOptions: QuoteOptions) => {
    idemKey.current = "";
    updateBulkCartItem(itemId, { options: nextOptions });
  }, []);

  const applyPeopleToAll = useCallback(
    (count: number) => {
      idemKey.current = "";
      for (const it of cartItems) {
        updateBulkCartItem(it.itemId, { options: { ...it.options, people: count } });
      }
    },
    [cartItems],
  );

  const applySidesToAll = useCallback(
    (qty: 1 | 2) => {
      idemKey.current = "";
      for (const it of validItems) {
        const d = designsBySlug.get(it.designSlug);
        if (!d) continue;
        const rates = activeRatesForDesign(d, placementRates);
        if (rates.length > 0) {
          const byCode = new Map(rates.map((r) => [r.placement_code, r]));
          const base = it.options.selections?.length ? it.options.selections : defaultSelectionsForDesign(d, placementRates);
          const nextSels: QuoteSelection[] = base.map((s) => {
            const r = byCode.get(s.placement);
            if (r?.unit_mode === "pair_package") return { ...s, quantity: 1 };
            return { ...s, quantity: qty };
          });
          updateBulkCartItem(it.itemId, { options: { ...it.options, selections: nextSels } });
        } else {
          const allowed = allowedSides(d.region);
          const handCode = (qty === 2 ? handRules[1]?.code : handRules[0]?.code) ?? handRules[0]?.code;
          const targetSide = qty === 2 && allowed.includes("both") ? "both" : allowed[0];
          const sideCode =
            sideRules.find((r) => r.code === targetSide || r.code === `side_${targetSide}`)?.code ?? sideRules[0]?.code;
          updateBulkCartItem(it.itemId, {
            options: {
              ...it.options,
              ...(handCode ? { hands: handCode } : {}),
              ...(sideCode ? { side: sideCode } : {}),
            },
          });
        }
      }
    },
    [validItems, designsBySlug, placementRates, handRules, sideRules],
  );

  const [batchNote, setBatchNote] = useState("");
  const applyNoteToAll = useCallback(() => {
    const trimmed = batchNote.trim();
    if (!trimmed) return;
    for (const it of validItems) {
      updateBulkCartItem(it.itemId, { specialRequirements: trimmed });
    }
  }, [batchNote, validItems]);

  // Locality compatibility check for fixed-artist designs.
  const localityMismatchNames = useMemo(() => {
    if (!address) return [];
    const missing: string[] = [];
    for (const it of validItems) {
      const d = designsBySlug.get(it.designSlug);
      if (d?.artist_id && d.localities.length > 0 && !d.localities.includes(address.locality)) {
        missing.push(`${d.name} (${d.artist_name ?? "Artist"})`);
      }
    }
    return missing;
  }, [address, validItems, designsBySlug]);

  function validateStep(targetStep: number): boolean {
    const nextErr: Record<string, string> = {};
    if (targetStep >= 1) {
      if (!validItems.length || hasUnavailableItems) {
        nextErr.items = "Please remove any unavailable design before continuing.";
      }
    }
    if (targetStep >= 2) {
      if (!address) {
        nextErr.address = "Choose the event address in Hyderabad.";
      }
      if (timeMode === "shared") {
        if (sharedMinute === null) {
          nextErr.slot = "Pick an event time slot for your designs.";
        }
      } else {
        const missing = validItems.filter((it) => {
          const sched = itemSchedules[it.itemId];
          return sched?.startMinute === undefined || sched?.startMinute === null;
        });
        if (missing.length > 0) {
          nextErr.slot = `Pick a time slot for every design (${missing.length} remaining).`;
        } else if (sameArtistOverlapError) {
          nextErr.slot = sameArtistOverlapError;
        }
      }
    }
    setErrors(nextErr);
    return Object.keys(nextErr).length === 0;
  }

  function gotoStep(n: number) {
    if (n > step && !validateStep(n)) return;
    setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submitBulkOrder() {
    if (!validateStep(2)) {
      gotoStep(1);
      return;
    }
    if (!acceptPolicy) {
      setErrors((e) => ({ ...e, policy: "Please accept the cancellation and refund policy." }));
      return;
    }
    if (!address || !validItems.length) return;
    setSubmitting(true);
    setSubmitError("");
    setPaymentPhase("creating");

    try {
      if (!idemKey.current) {
        idemKey.current =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID().replace(/-/g, "")
            : `blk_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
      }

      const payload = {
        items: validItems.map((it) => {
          const sched = itemSchedules[it.itemId];
          return {
            itemId: it.itemId,
            designSlug: it.designSlug,
            options: it.options,
            specialRequirements: it.specialRequirements ?? "",
            ...(timeMode === "separate"
              ? {
                  date: sched?.date || date,
                  startMinute: sched?.startMinute ?? undefined,
                }
              : {
                  date,
                  startMinute: sharedMinute ?? undefined,
                }),
          };
        }),
        ...(serverQuote?.coupon?.applied && appliedCoupon ? { couponCode: appliedCoupon } : {}),
        paymentMode,
        address: {
          ...(address.id ? { id: address.id } : {}),
          line: addressText(address),
          localityId: address.locality_id,
          city: "Hyderabad" as const,
          landmark: address.landmark ?? "",
          instructions: address.instructions ?? "",
          house: address.house,
          building: address.building,
          formatted: address.formatted_address,
          placeId: address.place_id ?? undefined,
          lat: address.lat,
          lng: address.lng,
          label: address.label,
          save: !address.id,
        },
        date,
        ...(timeMode === "shared" && sharedMinute !== null ? { startMinute: sharedMinute } : {}),
        acceptPolicy: true as const,
        website: "",
      };

      const res = await fetch("/api/bookings/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey.current,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.code === "slot_taken") {
          idemKey.current = "";
          if (address.locality_id) void loadBulkSlots(address.locality_id, date);
          setStep(1);
          setErrors({ slot: json.error });
        }
        if (json.code === "auth_required") setCustomer(null);
        throw new Error(json.error ?? "Could not create booking");
      }

      // Keep checkout status visible while Razorpay is open and during redirect so the empty-cart view never flashes.
      setCreatedOrder({ groupToken: json.groupToken, groupCode: json.groupCode });
      clearBulkCart();
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      }

      const outcome = await startBookingCheckout({ groupToken: json.groupToken }, setPaymentPhase).catch(() => "cancelled" as const);
      const query =
        outcome === "captured" || outcome === "pending" || outcome === "manual"
          ? "?new=1"
          : outcome === "verify_failed"
            ? "?new=1&pay=verify_failed"
            : "?new=1&pay=retry";
      router.push(`/booking/bulk/${json.groupToken}${query}`);
    } catch (e) {
      setPaymentPhase("idle");
      setSubmitError((e as Error).message);
      setSubmitting(false);
    }
  }

  if (createdOrder) {
    return (
      <div className="container-v py-12 md:py-16">
        <div className="mx-auto max-w-lg card p-8 text-center space-y-4">
          <p className="eyebrow">Order {createdOrder.groupCode ?? "reserved"}</p>
          <h1 className="text-3xl text-plum">
            {paymentPhase === "opening"
              ? "Complete your payment"
              : paymentPhase === "verifying"
                ? "Confirming your payment…"
                : "Opening your order…"}
          </h1>
          <p className="text-sm text-muted leading-relaxed">
            {paymentPhase === "opening"
              ? "Your slots are reserved. Finish the advance payment in the Razorpay window to confirm all bookings."
              : paymentPhase === "verifying"
                ? "Please wait a moment while we verify your payment with Razorpay."
                : "Your slots are reserved. Taking you to your order page…"}
          </p>
          <div className="pt-2">
            <Link href={`/booking/bulk/${createdOrder.groupToken}`} className="btn btn-primary">
              View order &amp; pay
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Empty cart view
  if (cartItems.length === 0) {
    return (
      <div className="container-v py-12 md:py-16">
        <div className="mx-auto max-w-lg card p-8 text-center space-y-4">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-blush text-plum">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
          </div>
          <h1 className="text-3xl text-plum">Your booking cart is empty</h1>
          <p className="text-sm text-muted leading-relaxed">
            Pick multiple mehendi designs — even across different artists — and customize placements, people count, address and time in a single checkout.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link href="/designs" className="btn btn-primary">
              Browse designs
            </Link>
            <Link href="/artists" className="btn btn-secondary">
              Explore artists
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const displaySubtotal = serverQuote?.subtotal_paise ?? optimisticQuotes.subtotal;
  const optimisticFullDiscount =
    paymentMode === "full" ? Math.round(((displaySubtotal * FULL_PAYMENT_DISCOUNT_PERCENT) / 100) / 100) * 100 : 0;
  const displayDiscount = serverQuote?.discount_paise ?? optimisticFullDiscount;
  const displayFee = serverQuote?.fee_paise ?? settings.platform_fee_paise;
  const displayTax = serverQuote?.tax_paise ?? 0;
  const displayTotal = serverQuote?.total_paise ?? Math.max(0, displaySubtotal - displayDiscount + displayFee);
  const displayAdvance =
    serverQuote?.advance_paise ?? (paymentMode === "full" ? displayTotal : Math.round((displayTotal * settings.advance_percent) / 100));
  const displayBalance = serverQuote?.balance_paise ?? Math.max(0, displayTotal - displayAdvance);
  const displayDuration = serverQuote?.total_duration_minutes ?? optimisticQuotes.totalDuration;
  const uniqueArtists = new Set(validItems.map((it) => designsBySlug.get(it.designSlug)?.artist_name || "VAISHORA Studio")).size;

  return (
    <div className="container-v py-6 md:py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Booking cart</p>
          <h1 className="mt-1 text-3xl md:text-4xl">
            {cartItems.length} {cartItems.length === 1 ? "design" : "designs"} in one order
          </h1>
          <p className="mt-1 text-sm text-muted">
            {uniqueArtists > 1
              ? `Across ${uniqueArtists} artists — paid and managed together under one order reference.`
              : "Customize every design individually and check out with a single advance payment."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/designs" className="btn btn-secondary btn-sm">
            + Add more designs
          </Link>
        </div>
      </div>

      {/* Step indicator */}
      <ol className="mb-6 grid grid-cols-3 gap-2" aria-label="Checkout steps">
        {STEPS.map((label, idx) => {
          const active = step === idx;
          const completed = step > idx;
          return (
            <li key={label}>
              <button
                type="button"
                onClick={() => idx <= step && gotoStep(idx)}
                disabled={idx > step}
                className={`w-full rounded-[var(--radius-sm)] border px-3 py-2 text-left text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? "border-plum bg-plum text-ivory"
                    : completed
                      ? "border-plum/30 bg-blush/70 text-plum hover:bg-blush"
                      : "hairline bg-white/70 text-muted"
                }`}
              >
                <span className="block truncate">{label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="space-y-5 min-w-0">
          {/* STEP 0: CUSTOMIZE DESIGNS */}
          {step === 0 && (
            <section className="space-y-4">
              {hasUnavailableItems && (
                <div className="rounded-[var(--radius-md)] border border-danger/30 bg-danger/5 p-3.5 text-sm text-danger" role="alert">
                  One or more designs in your cart are currently unavailable. Remove them to proceed.
                </div>
              )}
              {errors.items && <p className="field-error" role="alert">{errors.items}</p>}

              {validItems.length > 1 && (
                <div className="card p-4 bg-blush/35 border-plum/15 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-plum">Quick batch setup</p>
                      <p className="text-xs text-muted">Apply people, sides, or artist notes across all {validItems.length} designs at once, then adjust individual items below.</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-plum-ink">Sides for all:</span>
                      <button type="button" onClick={() => applySidesToAll(1)} className="chip text-xs py-1 min-h-8 bg-white">
                        1 side / hand
                      </button>
                      <button type="button" onClick={() => applySidesToAll(2)} className="chip text-xs py-1 min-h-8 bg-white">
                        Both sides
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-plum-ink">People all:</span>
                      {[1, 2, 3, 4].map((p) => (
                        <button key={p} type="button" onClick={() => applyPeopleToAll(p)} className="chip text-xs py-1 min-h-8 bg-white px-2.5">
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      maxLength={500}
                      value={batchNote}
                      onChange={(e) => setBatchNote(e.target.value)}
                      placeholder="Shared artist note for all designs (optional)"
                      className="input h-9 flex-1 min-w-48 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={applyNoteToAll}
                      disabled={!batchNote.trim()}
                      className="btn btn-secondary btn-sm h-9 text-xs"
                    >
                      Apply note to all
                    </button>
                  </div>
                </div>
              )}

              {cartItems.map((item, idx) => {
                const design = designsBySlug.get(item.designSlug);
                const unavailable = !design || design.status !== "active" || (design.artist_id && design.artist_is_published === false);
                const designRates = design ? activeRatesForDesign(design, placementRates) : [];
                const itemQuote = quoteByItemId.get(item.itemId) ?? optimisticQuotes.map.get(item.itemId);
                const sels = design
                  ? item.options.selections?.length
                    ? item.options.selections
                    : defaultSelectionsForDesign(design, placementRates)
                  : [];

                const handRates = designRates.filter((r) => !isFeetPlacement(r));
                const feetRates = designRates.filter((r) => isFeetPlacement(r));
                const handSel = getSelectedGroup(sels, designRates, false);
                const feetSel = getSelectedGroup(sels, designRates, true);
                const peopleCount = item.options.people ?? 1;

                const rateByCode = new Map(designRates.map((r) => [r.placement_code, r]));
                const handSels = sels.filter((s) => {
                  const r = rateByCode.get(s.placement);
                  return r && !isFeetPlacement(r);
                });
                const feetSels = sels.filter((s) => {
                  const r = rateByCode.get(s.placement);
                  return r && isFeetPlacement(r);
                });

                const handPair = handSel ? HAND_SIDE_PAIRS[handSel.rate.placement_code] : undefined;
                const hasFrontRate = !!(handPair && rateByCode.has(handPair.front));
                const hasBackRate = !!(handPair && rateByCode.has(handPair.back));
                const hasFrontSel = !!(handPair && handSels.some((s) => s.placement === handPair.front));
                const hasBackSel = !!(handPair && handSels.some((s) => s.placement === handPair.back));
                const handSideMode: "front" | "back" | "both" =
                  hasFrontRate && hasBackRate
                    ? hasFrontSel && hasBackSel
                      ? "both"
                      : hasBackSel
                        ? "back"
                        : "front"
                    : (handSel?.quantity ?? 1) >= 2
                      ? "both"
                      : hasBackRate && !hasFrontRate
                        ? "back"
                        : "front";

                const updateGroupSelection = (feet: boolean, code: PlacementCode | "", quantity?: number) => {
                  const otherSels = feet ? handSels : feetSels;
                  if (!code && otherSels.length === 0) return; // Always keep at least one placement
                  const nextSels: QuoteSelection[] = [...otherSels];
                  if (code) {
                    const targetRate = rateByCode.get(code);
                    const maxQ = targetRate?.unit_mode === "pair_package" ? 1 : 2;
                    const q = Math.min(maxQ, Math.max(1, quantity ?? (targetRate?.unit_mode === "pair_package" ? 1 : 2)));
                    nextSels.push({ placement: code, quantity: q });
                  }
                  updateItemOptions(item.itemId, { ...item.options, selections: nextSels });
                };

                const updateHandSideMode = (mode: "front" | "back" | "both") => {
                  if (!handSel) return;
                  const nextSels: QuoteSelection[] = [...feetSels];
                  if (handPair && hasFrontRate && hasBackRate) {
                    if (mode === "front") nextSels.push({ placement: handPair.front, quantity: 1 });
                    else if (mode === "back") nextSels.push({ placement: handPair.back, quantity: 1 });
                    else {
                      nextSels.push({ placement: handPair.front, quantity: 1 });
                      nextSels.push({ placement: handPair.back, quantity: 1 });
                    }
                  } else {
                    nextSels.push({ placement: handSel.rate.placement_code, quantity: mode === "both" ? 2 : 1 });
                  }
                  updateItemOptions(item.itemId, { ...item.options, selections: nextSels });
                };

                return (
                  <article key={item.itemId} className="card p-4 sm:p-5 space-y-4">
                    <div className="flex items-start gap-3.5">
                      <div className="relative h-20 w-20 flex-none overflow-hidden rounded-[var(--radius-sm)] bg-blush/50 border hairline">
                        {design?.photos?.[0] || item.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={design?.photos?.[0] || item.photoUrl || ""}
                            alt={item.designName}
                            className="h-full w-full object-cover"
                          />
                        ) : design ? (
                          <HandIllustration side={previewSide(design)} art={previewArt(design)} className="h-full w-full" />
                        ) : null}
                        <span className="absolute top-1 left-1 grid h-5 min-w-5 place-items-center rounded-full bg-plum/90 px-1 text-[10px] font-bold text-ivory">
                          {idx + 1}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                              {design?.category_name ?? item.categoryName}
                            </p>
                            <h2 className="truncate font-display text-xl text-plum">
                              <Link href={`/designs/${item.designSlug}`} className="hover:underline">
                                {design?.name ?? item.designName}
                              </Link>
                            </h2>
                            <p className="mt-0.5 text-xs text-muted">
                              {design?.artist_name ? (
                                <span>By <strong className="text-plum-ink">{design.artist_name}</strong></span>
                              ) : (
                                <span>Matched verified VAISHORA artist</span>
                              )}
                            </p>
                          </div>

                          <div className="text-right flex-none">
                            {itemQuote ? (
                              <>
                                <p className="text-base font-semibold text-plum">{formatPaise(itemQuote.subtotal_paise)}</p>
                                <p className="text-[11px] text-muted">{formatDuration(itemQuote.duration_minutes)}</p>
                              </>
                            ) : (
                              <p className="text-sm text-muted">{formatPaise(item.basePricePaise)}</p>
                            )}
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {unavailable ? (
                            <span className="badge text-danger border-danger/30 bg-danger/5">Currently unavailable</span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => removeFromBulkCart(item.itemId)}
                            className="ml-auto text-xs font-semibold text-danger hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>

                    {!unavailable && design && (
                      <div className="border-t hairline pt-3.5 space-y-3.5">
                        {designRates.length > 0 ? (
                          <div className="grid gap-3 sm:grid-cols-2">
                            {handRates.length > 0 && (
                              <div className="space-y-2">
                                <label className="block text-xs font-semibold text-plum-ink">
                                  Hands &amp; Arms
                                </label>
                                <CustomSelect
                                  size="sm"
                                  ariaLabel={`Hand placement for ${design.name}`}
                                  value={handSel?.rate.placement_code ?? ""}
                                  onChange={(v) => updateGroupSelection(false, (v || "") as PlacementCode | "", handSel?.quantity)}
                                  options={[
                                    {
                                      value: "",
                                      label: "None (skip hands)",
                                      disabled: !feetSel,
                                      description: !feetSel ? "Select a feet placement first to skip hands" : undefined,
                                    },
                                    ...handRates.map((r) => ({
                                      value: r.placement_code,
                                      label: `${r.label || PLACEMENT_META[r.placement_code].label} · ${formatPaise(r.price_paise)}`,
                                      description: `${formatDuration(r.duration_minutes)}${r.unit_mode === "pair_package" ? " (both hands package)" : " per side"}`,
                                    })),
                                  ]}
                                />
                                {handSel && handSel.rate.unit_mode === "per_side" && (
                                  <CustomSelect
                                    size="sm"
                                    ariaLabel={`Hand side for ${design.name}`}
                                    value={handSideMode}
                                    onChange={(v) => updateHandSideMode(v as "front" | "back" | "both")}
                                    options={
                                      hasFrontRate && hasBackRate
                                        ? [
                                            { value: "front", label: "Front" },
                                            { value: "back", label: "Back" },
                                            { value: "both", label: "Front & Back" },
                                          ]
                                        : [
                                            { value: hasBackRate ? "back" : "front", label: hasBackRate ? "Back (1 side)" : "Front (1 side)" },
                                            { value: "both", label: "Front & Back (Both sides)" },
                                          ]
                                    }
                                  />
                                )}
                                {handSel && handSel.rate.unit_mode === "pair_package" && (
                                  <p className="text-[11px] text-muted">Complete both-hands package included</p>
                                )}
                              </div>
                            )}

                            {feetRates.length > 0 && (
                              <div className="space-y-2">
                                <label className="block text-xs font-semibold text-plum-ink">
                                  Feet &amp; Legs
                                </label>
                                <CustomSelect
                                  size="sm"
                                  ariaLabel={`Feet placement for ${design.name}`}
                                  value={feetSel?.rate.placement_code ?? ""}
                                  onChange={(v) => updateGroupSelection(true, (v || "") as PlacementCode | "", feetSel?.quantity)}
                                  options={[
                                    {
                                      value: "",
                                      label: "None (skip feet)",
                                      disabled: !handSel,
                                      description: !handSel ? "Select a hand placement first to skip feet" : undefined,
                                    },
                                    ...feetRates.map((r) => ({
                                      value: r.placement_code,
                                      label: `${r.label || PLACEMENT_META[r.placement_code].label} · ${formatPaise(r.price_paise)}`,
                                      description: `${formatDuration(r.duration_minutes)}${r.unit_mode === "pair_package" ? " (both feet package)" : " per foot"}`,
                                    })),
                                  ]}
                                />
                                {feetSel && feetSel.rate.unit_mode === "per_side" && (
                                  <CustomSelect
                                    size="sm"
                                    ariaLabel={`Feet count for ${design.name}`}
                                    value={String(feetSel.quantity)}
                                    onChange={(v) => updateGroupSelection(true, feetSel.rate.placement_code, Number(v))}
                                    options={[
                                      { value: "1", label: feetSel.rate.placement_code === "half_leg" ? "1 Leg" : "1 Foot" },
                                      { value: "2", label: feetSel.rate.placement_code === "half_leg" ? "Both Legs" : "Both Feet" },
                                    ]}
                                  />
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          /* Legacy placement fallback */
                          <div className="grid gap-3 sm:grid-cols-3">
                            {handRules.length > 0 && (
                              <div>
                                <span className="block text-xs font-semibold text-plum-ink mb-1">Hands / Feet</span>
                                <div className="flex flex-wrap gap-1.5">
                                  {handRules.map((hr) => {
                                    const activeCode = item.options.hands ?? (handRules.find((r) => r.is_default)?.code ?? handRules[0].code);
                                    return (
                                      <button
                                        key={hr.code}
                                        type="button"
                                        onClick={() => updateItemOptions(item.itemId, { ...item.options, hands: hr.code })}
                                        className={`chip text-xs py-1 min-h-8 ${activeCode === hr.code ? "border-plum bg-plum text-ivory" : ""}`}
                                      >
                                        {hr.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                            {design.region !== "feet" && sideRules.length > 0 && (
                              <div>
                                <span className="block text-xs font-semibold text-plum-ink mb-1">Sides</span>
                                <div className="flex flex-wrap gap-1.5">
                                  {sideRules
                                    .filter((sr) => allowedSides(design.region).some((s) => sr.code === s || sr.code.endsWith(`_${s}`)))
                                    .map((sr) => {
                                      const activeSide = item.options.side ?? (sideRules.find((r) => r.is_default)?.code ?? sideRules[0]?.code);
                                      return (
                                        <button
                                          key={sr.code}
                                          type="button"
                                          onClick={() => updateItemOptions(item.itemId, { ...item.options, side: sr.code })}
                                          className={`chip text-xs py-1 min-h-8 ${activeSide === sr.code ? "border-plum bg-plum text-ivory" : ""}`}
                                        >
                                          {sr.label}
                                        </button>
                                      );
                                    })}
                                </div>
                              </div>
                            )}
                            {design.region !== "feet" && coverageRules.length > 0 && (
                              <div>
                                <span className="block text-xs font-semibold text-plum-ink mb-1">Coverage</span>
                                <div className="flex flex-wrap gap-1.5">
                                  {coverageRules.map((cr) => {
                                    const activeCov = item.options.coverage ?? (coverageRules.find((r) => r.is_default)?.code ?? coverageRules[0].code);
                                    return (
                                      <button
                                        key={cr.code}
                                        type="button"
                                        onClick={() => updateItemOptions(item.itemId, { ...item.options, coverage: cr.code })}
                                        className={`chip text-xs py-1 min-h-8 ${activeCov === cr.code ? "border-plum bg-plum text-ivory" : ""}`}
                                      >
                                        {cr.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="grid gap-3 sm:grid-cols-[auto_1fr] sm:items-end">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-xs font-semibold text-plum-ink">People</span>
                              {cartItems.length > 1 && peopleCount > 1 && (
                                <button
                                  type="button"
                                  onClick={() => applyPeopleToAll(peopleCount)}
                                  className="text-[11px] font-semibold text-rose-deep hover:underline"
                                >
                                  Apply {peopleCount} to all
                                </button>
                              )}
                            </div>
                            <div className="inline-flex items-center rounded-[var(--radius-sm)] border hairline bg-white">
                              <button
                                type="button"
                                aria-label="Decrease people count"
                                disabled={peopleCount <= 1}
                                onClick={() => updateItemOptions(item.itemId, { ...item.options, people: Math.max(1, peopleCount - 1) })}
                                className="grid h-9 w-9 place-items-center text-plum disabled:opacity-40"
                              >
                                −
                              </button>
                              <span className="w-8 text-center text-sm font-semibold text-plum-ink">{peopleCount}</span>
                              <button
                                type="button"
                                aria-label="Increase people count"
                                disabled={peopleCount >= 20}
                                onClick={() => updateItemOptions(item.itemId, { ...item.options, people: Math.min(20, peopleCount + 1) })}
                                className="grid h-9 w-9 place-items-center text-plum disabled:opacity-40"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div>
                            <label htmlFor={`note-${item.itemId}`} className="block text-xs font-semibold text-plum-ink mb-1">
                              Special note for artist <span className="font-normal text-muted">(optional)</span>
                            </label>
                            <input
                              id={`note-${item.itemId}`}
                              type="text"
                              maxLength={500}
                              placeholder="E.g. Bride's initials, extra peacock motif, allergy note…"
                              value={item.specialRequirements ?? ""}
                              onChange={(e) => updateBulkCartItem(item.itemId, { specialRequirements: e.target.value })}
                              className="input h-9 text-sm"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}

          {/* STEP 1: ADDRESS, DATE & TIME */}
          {step === 1 && (
            <section className="space-y-5">
              <div className="card p-4 sm:p-5 space-y-4">
                <AddressBook
                  signedIn={!!customer}
                  selected={address}
                  onSelect={(a) => {
                    setAddress(a);
                    setErrors((e) => ({ ...e, address: "", slot: "" }));
                  }}
                  invalid={!!errors.address}
                />
                {errors.address && <p className="field-error" role="alert">{errors.address}</p>}
                {localityMismatchNames.length > 0 && address && (
                  <div className="rounded-[var(--radius-sm)] border border-danger/30 bg-danger/5 p-3 text-xs text-danger" role="alert">
                    The selected artist(s) for {localityMismatchNames.join(", ")} do not currently serve <strong>{address.locality}</strong>. Choose another Hyderabad area or remove that design.
                  </div>
                )}
              </div>

              <div className="card p-4 sm:p-5 space-y-4">
                <div>
                  <h2 className="font-display text-2xl text-plum">Event date &amp; timing</h2>
                  <p className="text-sm text-muted">
                    Schedule all {validItems.length} designs for the same start time (with separate artists) or pick individual times.
                  </p>
                </div>

                <div>
                  <label htmlFor="bulk-date" className="block text-xs font-semibold text-plum-ink mb-2">
                    Primary event date (IST)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {quickDates.map((d) => (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => {
                          setDate(d.date);
                          setErrors((e) => ({ ...e, slot: "" }));
                        }}
                        className={`chip text-xs sm:text-sm ${date === d.date ? "border-plum bg-plum text-ivory" : ""}`}
                      >
                        {d.label}
                      </button>
                    ))}
                    <input
                      id="bulk-date"
                      type="date"
                      min={today}
                      max={maxDate}
                      value={date}
                      onChange={(e) => {
                        if (e.target.value) {
                          setDate(e.target.value);
                          setErrors((err) => ({ ...err, slot: "" }));
                        }
                      }}
                      className="input h-10 w-auto text-sm"
                    />
                  </div>
                </div>

                {!address ? (
                  <p className="rounded-[var(--radius-sm)] bg-blush/50 p-3 text-sm text-muted">
                    Select your Hyderabad address above to view available time slots.
                  </p>
                ) : slotsLoading ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" aria-busy="true">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <span key={i} className="sk h-10 rounded-[var(--radius-sm)]" />
                    ))}
                  </div>
                ) : slotsError ? (
                  <p className="field-error" role="alert">{slotsError}</p>
                ) : slotsData ? (
                  <div className="space-y-4">
                    {slotsData.sameArtistConflict && (
                      <div className="rounded-[var(--radius-md)] border border-gold/50 bg-blush/60 p-3.5 text-sm text-plum-ink">
                        <p className="font-semibold text-plum">Sequential schedule needed for same artist</p>
                        <p className="mt-0.5 text-xs text-muted">
                          Two or more selected designs are offered by the same artist, so they cannot start simultaneously. Pick sequential times on {formatIstDateString(date)} or choose separate dates per design.
                        </p>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {!slotsData.sameArtistConflict && validItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setTimeMode("shared");
                            setErrors((e) => ({ ...e, slot: "" }));
                          }}
                          className={`chip text-xs sm:text-sm ${timeMode === "shared" ? "border-plum bg-plum text-ivory" : ""}`}
                        >
                          Same time for all ({validItems.length} artists)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setTimeMode("separate");
                          setErrors((e) => ({ ...e, slot: "" }));
                        }}
                        className={`chip text-xs sm:text-sm ${timeMode === "separate" ? "border-plum bg-plum text-ivory" : ""}`}
                      >
                        Pick separate times per design
                      </button>

                      {timeMode === "separate" && validItems.length > 1 && (
                        <button
                          type="button"
                          onClick={autoPickSequential}
                          className="btn btn-secondary btn-sm ml-auto text-xs"
                        >
                          Auto-pick back-to-back times
                        </button>
                      )}
                    </div>

                    {timeMode === "shared" ? (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-plum-ink">
                          Choose start time on {formatIstDateString(date, true)}
                        </p>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                          {slotsData.sharedSlots.map((s) => (
                            <button
                              key={s.start_minute}
                              type="button"
                              disabled={!s.available}
                              onClick={() => {
                                setSharedMinute(s.start_minute);
                                setErrors((e) => ({ ...e, slot: "" }));
                              }}
                              className={`min-h-10 rounded-[var(--radius-sm)] border px-2 py-1.5 text-xs font-semibold transition-colors ${
                                sharedMinute === s.start_minute
                                  ? "border-plum bg-plum text-ivory"
                                  : s.available
                                    ? "hairline bg-white text-plum-ink hover:border-plum"
                                    : "hairline bg-ivory text-muted/40 line-through cursor-not-allowed"
                              }`}
                            >
                              {formatMinutes(s.start_minute)}
                            </button>
                          ))}
                        </div>
                        {slotsData.sharedSlots.every((s) => !s.available) && (
                          <p className="text-xs text-muted">
                            No simultaneous time fits all designs on this date. Try picking separate times or choosing another date.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {validItems.map((it, idx) => {
                          const d = designsBySlug.get(it.designSlug);
                          const sched = itemSchedules[it.itemId] ?? { date, startMinute: null };
                          const itemDate = sched.date || date;
                          const cacheKey = `${it.itemId}:${itemDate}`;
                          const list = itemDate === date ? (slotsData.itemSlots[it.itemId] ?? []) : (customDateSlots[cacheKey] ?? []);
                          const loadingItem = itemDate !== date && customDateLoading[cacheKey];

                          return (
                            <div key={it.itemId} className="rounded-[var(--radius-md)] border hairline bg-ivory/40 p-3.5 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="text-sm font-semibold text-plum-ink">
                                    {idx + 1}. {d?.name ?? it.designName}
                                  </p>
                                  <p className="text-xs text-muted">
                                    {d?.artist_name ? `Artist: ${d.artist_name}` : "Matched artist"} ·{" "}
                                    {formatDuration(
                                      quoteByItemId.get(it.itemId)?.duration_minutes ??
                                        optimisticQuotes.map.get(it.itemId)?.duration_minutes ??
                                        it.durationMinutes,
                                    )}
                                  </p>
                                </div>
                                <input
                                  type="date"
                                  min={today}
                                  max={maxDate}
                                  value={itemDate}
                                  aria-label={`Event date for ${it.designName}`}
                                  onChange={(e) => {
                                    const nextD = e.target.value;
                                    if (!nextD) return;
                                    setItemSchedules((prev) => ({
                                      ...prev,
                                      [it.itemId]: { date: nextD, startMinute: null },
                                    }));
                                    if (nextD !== date) {
                                      void fetchSlotsForItemDate(it, nextD);
                                    }
                                  }}
                                  className="input h-9 w-auto text-xs"
                                />
                              </div>

                              {loadingItem ? (
                                <div className="grid grid-cols-4 gap-2" aria-busy="true">
                                  {Array.from({ length: 4 }).map((_, k) => (
                                    <span key={k} className="sk h-9 rounded-[var(--radius-sm)]" />
                                  ))}
                                </div>
                              ) : (
                                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                                  {list.map((s) => (
                                    <button
                                      key={s.start_minute}
                                      type="button"
                                      disabled={!s.available}
                                      onClick={() => {
                                        setItemSchedules((prev) => ({
                                          ...prev,
                                          [it.itemId]: { date: itemDate, startMinute: s.start_minute },
                                        }));
                                        setErrors((e) => ({ ...e, slot: "" }));
                                      }}
                                      className={`min-h-9 rounded-[var(--radius-sm)] border px-2 py-1 text-xs font-semibold transition-colors ${
                                        sched.startMinute === s.start_minute
                                          ? "border-plum bg-plum text-ivory"
                                          : s.available
                                            ? "hairline bg-white text-plum-ink hover:border-plum"
                                            : "hairline bg-ivory text-muted/40 line-through cursor-not-allowed"
                                      }`}
                                    >
                                      {formatMinutes(s.start_minute)}
                                    </button>
                                  ))}
                                </div>
                              )}
                              {!loadingItem && list.length > 0 && list.every((s) => !s.available) && (
                                <p className="text-xs text-muted">No open slots on {formatIstDateString(itemDate)}. Try another date.</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {(errors.slot || sameArtistOverlapError) && (
                      <p className="field-error" role="alert">
                        {errors.slot || sameArtistOverlapError}
                      </p>
                    )}
                  </div>
                ) : null}
              </div>
            </section>
          )}

          {/* STEP 2: ACCOUNT, REVIEW & PAY */}
          {step === 2 && (
            <section className="space-y-5">
              {!customer && !guestMode ? (
                <SignInCard
                  designSlug="cart"
                  googleEnabled={googleEnabled}
                  initialError={authUrlError}
                  onBeforeGoogleRedirect={saveDraft}
                  onSignedIn={(c) => setCustomer(c)}
                  onGuest={() => setGuestMode(true)}
                />
              ) : !customer || !customer.profile_complete ? (
                <QuickProfile
                  guest={!customer}
                  customer={
                    customer ?? {
                      id: "",
                      name: "",
                      phone: null,
                      email: null,
                      gender: null,
                      address_line: null,
                      locality_id: null,
                      landmark: null,
                      profile_complete: false,
                    }
                  }
                  onSaved={(c) => {
                    setCustomer(c);
                    setGuestMode(false);
                  }}
                />
              ) : (
                <div className="card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted font-semibold">Booking as</p>
                    <p className="font-semibold text-plum-ink">
                      {customer.name} · {customer.phone}
                    </p>
                    {customer.email && <p className="text-xs text-muted">{customer.email}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCustomer({ ...customer, profile_complete: false })}
                    className="text-xs font-semibold text-rose-deep hover:underline"
                  >
                    Edit contact details
                  </button>
                </div>
              )}

              <div className="card p-4 sm:p-5 space-y-4">
                <h2 className="font-display text-2xl text-plum">Review your order</h2>
                {address && (
                  <div className="rounded-[var(--radius-sm)] bg-blush/50 p-3 text-sm">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">Shared event location</p>
                    <p className="mt-0.5 font-semibold text-plum-ink">{address.label} · {address.locality}</p>
                    <p className="text-muted">{addressText(address)}</p>
                  </div>
                )}

                <ul className="divide-y hairline">
                  {validItems.map((it, idx) => {
                    const d = designsBySlug.get(it.designSlug);
                    const q = quoteByItemId.get(it.itemId) ?? optimisticQuotes.map.get(it.itemId);
                    const sched = timeMode === "separate" ? itemSchedules[it.itemId] : { date, startMinute: sharedMinute };
                    const itemDate = sched?.date || date;
                    const start = sched?.startMinute ?? 0;
                    const dur = q?.duration_minutes ?? d?.duration_minutes ?? 60;

                    return (
                      <li key={it.itemId} className="py-3 flex flex-wrap items-start justify-between gap-2 text-sm">
                        <div className="min-w-0">
                          <p className="font-semibold text-plum-ink">
                            {idx + 1}. {d?.name ?? it.designName}
                          </p>
                          <p className="text-xs text-muted">
                            {summaryChipsForItem(it, d, placementRates)}
                          </p>
                          <p className="mt-0.5 text-xs text-plum">
                            {formatIstDateString(itemDate)} · {formatMinutes(start)} – {formatMinutes(start + dur)} ·{" "}
                            {d?.artist_name ?? "Studio-matched artist"}
                          </p>
                          {it.specialRequirements && (
                            <p className="mt-0.5 text-xs text-muted italic">Note: {it.specialRequirements}</p>
                          )}
                        </div>
                        <span className="font-semibold text-plum-ink">{q ? formatPaise(q.subtotal_paise) : "—"}</span>
                      </li>
                    );
                  })}
                </ul>

                <div className="space-y-2.5 pt-2 border-t hairline">
                <p className="text-sm font-semibold text-plum-ink">Choose how you want to pay</p>
                <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment option">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={paymentMode === "advance"}
                    onClick={() => setPaymentMode("advance")}
                    className={`option-card rounded-[var(--radius-md)] border p-4 text-left transition-all ${
                      paymentMode === "advance"
                        ? "border-plum bg-blush/60 shadow-[0_0_0_1.5px_var(--color-plum)]"
                        : "hairline bg-white hover:border-rose"
                    }`}
                  >
                    <p className="font-semibold text-plum-ink">{settings.advance_percent}% Advance online</p>
                    <p className="mt-1 text-xs text-muted leading-relaxed">
                      Pay {settings.advance_percent}% now via Razorpay and the remaining {100 - settings.advance_percent}% to the artist after work (Cash / UPI).
                    </p>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={paymentMode === "full"}
                    onClick={() => setPaymentMode("full")}
                    className={`option-card relative rounded-[var(--radius-md)] border p-4 text-left transition-all ${
                      paymentMode === "full"
                        ? "border-plum bg-blush/70 shadow-[0_0_0_1.5px_var(--color-plum)]"
                        : "border-gold/60 bg-gradient-to-br from-blush/40 to-ivory hover:border-plum"
                    }`}
                  >
                    <span className="inline-flex items-center rounded-full bg-plum px-2.5 py-0.5 text-[11px] font-semibold text-ivory">
                      Save {FULL_PAYMENT_DISCOUNT_PERCENT}% instantly
                    </span>
                    <p className="mt-2 font-semibold text-plum-ink">Full online payment (100%)</p>
                    <p className="mt-1 text-xs text-muted leading-relaxed">
                      Pay 100% online now, get an instant {FULL_PAYMENT_DISCOUNT_PERCENT}% discount, and ₹0 due after work.
                    </p>
                  </button>
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-muted cursor-pointer pt-2 border-t hairline">
                  <input
                    type="checkbox"
                    checked={acceptPolicy}
                    onChange={(e) => {
                      setAcceptPolicy(e.target.checked);
                      setErrors((err) => ({ ...err, policy: "" }));
                    }}
                    className="mt-0.5 h-4 w-4 accent-plum"
                  />
                  <span>
                    I understand each session requires a {settings.advance_percent}% advance held until payment verification. Free cancellation up to {settings.cancellation.full_refund_hours}h before start; {settings.cancellation.partial_refund_percent}% refund between {settings.cancellation.partial_refund_hours}h–{settings.cancellation.full_refund_hours}h.{" "}
                    <Link href="/refunds" target="_blank" className="link">
                      Refund policy
                    </Link>
                  </span>
                </label>
                {errors.policy && <p className="field-error" role="alert">{errors.policy}</p>}
                {submitError && <p className="field-error" role="alert">{submitError}</p>}

                {paymentPhase !== "idle" && (
                  <p className="rounded-[var(--radius-sm)] bg-blush px-3 py-2 text-xs font-semibold text-plum" role="status">
                    {paymentPhase === "creating"
                      ? "Reserving all slots and preparing your payment…"
                      : paymentPhase === "opening"
                        ? "Opening Razorpay checkout…"
                        : "Verifying your payment…"}
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Action bar */}
          <div
            className="sticky bottom-[var(--tabbar-h)] z-20 -mx-4 flex items-center gap-3 border-t hairline bg-ivory/95 px-4 py-3 backdrop-blur-md sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0"
            style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
          >
            {step > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => gotoStep(step - 1)} disabled={submitting}>
                Back
              </button>
            )}
            <div className="ml-auto flex items-center gap-3">
              <span className="text-sm font-semibold text-plum lg:hidden">
                {formatPaise(displayAdvance)} adv
              </span>
              {step === 0 ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => gotoStep(1)}
                  disabled={!validItems.length || hasUnavailableItems}
                >
                  Continue to address &amp; time
                </button>
              ) : step === 1 ? (
                <button type="button" className="btn btn-primary" onClick={() => gotoStep(2)}>
                  Continue to checkout
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={submitting || !customer?.profile_complete || quoteLoading || !serverQuote}
                  onClick={submitBulkOrder}
                >
                  {submitting
                    ? "Processing…"
                    : paymentMode === "full"
                      ? `Pay ${formatPaise(displayAdvance)} (5% off)`
                      : `Pay ${formatPaise(displayAdvance)} advance`}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Summary sidebar */}
        <aside className="card p-5 space-y-4 lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl text-plum">Order summary</h2>
            <span className="badge">{validItems.length} {validItems.length === 1 ? "item" : "items"}</span>
          </div>

          <ul className="space-y-2 text-sm">
            {validItems.map((it) => {
              const q = quoteByItemId.get(it.itemId) ?? optimisticQuotes.map.get(it.itemId);
              const d = designsBySlug.get(it.designSlug);
              return (
                <li key={it.itemId} className="flex items-start justify-between gap-2 text-xs">
                  <span className="min-w-0 text-muted">
                    <span className="block truncate font-semibold text-plum-ink">{d?.name ?? it.designName}</span>
                    {d?.artist_name ? `by ${d.artist_name}` : "Matched artist"}
                  </span>
                  <span className="flex-none font-semibold text-plum-ink">{q ? formatPaise(q.subtotal_paise) : "—"}</span>
                </li>
              );
            })}
          </ul>

          {/* Promo coupon */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedCoupon(couponInput.trim().toUpperCase());
            }}
            className="flex gap-2 pt-2 border-t hairline"
          >
            <input
              type="text"
              placeholder="Promo code"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              disabled={quoteLoading}
              className="input h-9 flex-1 text-xs uppercase"
            />
            <button type="submit" className="btn btn-secondary btn-sm h-9 text-xs" disabled={quoteLoading || !couponInput.trim()}>
              {quoteLoading && appliedCoupon ? "Applying…" : "Apply"}
            </button>
            {appliedCoupon && (
              <button
                type="button"
                className="btn btn-ghost btn-sm h-9 text-xs"
                disabled={quoteLoading}
                onClick={() => {
                  setCouponInput("");
                  setAppliedCoupon("");
                }}
              >
                Remove
              </button>
            )}
          </form>
          {serverQuote?.coupon && (
            <p className={`text-xs ${serverQuote.coupon.applied ? "text-green-700" : "text-danger"}`}>
              {serverQuote.coupon.message}
            </p>
          )}
          {quoteError && <p className="text-xs text-danger">{quoteError}</p>}

          <dl className="space-y-1.5 border-t hairline pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Designs subtotal</dt>
              <dd>{formatPaise(displaySubtotal)}</dd>
            </div>
            {displayDiscount > 0 && (
              <div className="flex justify-between text-green-700">
                <dt>Promo discount</dt>
                <dd>−{formatPaise(displayDiscount)}</dd>
              </div>
            )}
            {displayFee > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">Platform fee</dt>
                <dd>{formatPaise(displayFee)}</dd>
              </div>
            )}
            {displayTax > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">GST</dt>
                <dd>{formatPaise(displayTax)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t hairline pt-2 text-base font-semibold text-plum">
              <dt>Combined total</dt>
              <dd>{quoteLoading ? "Calculating…" : formatPaise(displayTotal)}</dd>
            </div>
            <div className="flex justify-between text-sm font-semibold text-rose-deep">
              <dt>Payable now ({settings.advance_percent}% advance)</dt>
              <dd>{formatPaise(displayAdvance)}</dd>
            </div>
            <div className="flex justify-between text-xs text-muted">
              <dt>Balance due across sessions</dt>
              <dd>{formatPaise(displayBalance)}</dd>
            </div>
            <div className="flex justify-between text-xs text-muted pt-1">
              <dt>Total service time</dt>
              <dd>{formatDuration(displayDuration)}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
