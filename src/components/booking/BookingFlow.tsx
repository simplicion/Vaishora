"use client";

import Link from "next/link";
import { AddToCartButton } from "@/components/cart/AddToCartButton";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { HandIllustration } from "@/components/hand/HandIllustration";
import { DesignMedia } from "@/components/studio/DesignMedia";
import { previewArt, previewSide, StudioDesign } from "@/components/studio/types";
import { formatPaise } from "@/lib/money";
import { addDays, formatIstDateString, formatMinutes, istDateString, istWeekday } from "@/lib/time";
import type {
  CategoryBundleRule,
  CategoryPlacementRate,
  PlacementCode,
  PricingRule,
  Quote,
  QuoteSelection,
} from "@/lib/pricing";
import { activeRatesForDesign, allowedSides, computeQuote, defaultSelectionsForDesign, FULL_PAYMENT_DISCOUNT_PERCENT, type PaymentMode } from "@/lib/pricing";
import { CustomerLite, QuickProfile, SignInCard } from "./CheckoutAccount";
import { AddressBook } from "@/components/address/AddressBook";
import { addressText, type PickedAddress } from "@/components/address/AddressPicker";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { preloadRazorpay, startBookingCheckout } from "@/lib/payments/razorpay-checkout";
import { trackMetaEvent, trackMetaPurchaseOnce } from "@/lib/meta-pixel";
import { PolicySheet } from "./PolicySheet";
import { TimeSlotSheet } from "./TimeSlotSheet";

interface RuleLite {
  code: string;
  group_code: string;
  label: string;
  description: string;
  is_default: boolean;
}

interface Policy {
  advancePercent: number;
  holdMinutes: number;
  fullRefundHours: number;
  partialRefundHours: number;
  partialRefundPercent: number;
  bookingWindowDays: number;
}

type PricingSettings = Pick<Parameters<typeof computeQuote>[2], "platform_fee_paise" | "gst_enabled" | "gst_rate_bp" | "advance_percent">;

interface Props {
  design: StudioDesign;
  rules: Array<RuleLite | PricingRule>;
  placementRates?: CategoryPlacementRate[];
  bundleRules?: CategoryBundleRule[];
  pricingSettings?: PricingSettings;
  localities: { id: number; name: string }[];
  policy: Policy;
  googleEnabled?: boolean;
}

interface Slot {
  start_minute: number;
  available: boolean;
  reason?: string;
}

const STEPS = ["Customize", "Address, date & time", "Checkout"] as const;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const TWO_SIDED_TIERS = [
  { key: "palm", label: "Palm", front: "front_palm" as PlacementCode, back: "back_palm" as PlacementCode },
  { key: "wrist", label: "Wrist", front: "front_wrist" as PlacementCode, back: "back_wrist" as PlacementCode },
  { key: "arm", label: "Arm", front: "front_arm" as PlacementCode, back: "back_arm" as PlacementCode },
] as const;

const HAND_CODES = new Set<PlacementCode>([
  "front_palm",
  "back_palm",
  "front_wrist",
  "back_wrist",
  "front_arm",
  "back_arm",
  "bridal_full_arm",
]);
const FEET_CODES = new Set<PlacementCode>(["feet", "half_leg", "bridal_full_feet"]);

type Errors = Record<string, string>;

function newIdempotencyKey() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function BookingFlow({
  design,
  rules,
  placementRates = [],
  bundleRules = [],
  pricingSettings,
  localities,
  policy,
  googleEnabled = true,
}: Props) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [showPreview, setShowPreview] = useState(false);

  const availableRates = useMemo(() => activeRatesForDesign(design, placementRates), [design, placementRates]);
  const usePlacementMode = availableRates.length > 0;
  const rateByCode = useMemo(() => new Map(availableRates.map((r) => [r.placement_code, r])), [availableRates]);

  const [selections, setSelections] = useState<QuoteSelection[]>(() =>
    availableRates.length ? defaultSelectionsForDesign(design, availableRates) : [],
  );

  // Legacy fallback state (only used when design has zero category_placement_rates)
  const isFeet = design.region === "feet";
  const sides = allowedSides(design.region);
  const byGroup = (g: string) => rules.filter((r) => r.group_code === g);
  const def = (g: string, allowed?: string[]) => {
    const list = byGroup(g).filter((r) => !allowed || allowed.includes(r.code));
    return (list.find((r) => r.is_default) ?? list[0])?.code ?? "";
  };
  const [hands, setHands] = useState(def("hands"));
  const [side, setSide] = useState(isFeet ? "" : def("side", sides));
  const [coverage, setCoverage] = useState(isFeet ? "" : def("coverage"));
  const [addons, setAddons] = useState<string[]>([]);

  const [people, setPeople] = useState(1);
  const [special, setSpecial] = useState("");

  // Customer account (at checkout if not already signed in)
  const [customer, setCustomer] = useState<CustomerLite | null>(null);
  const [guest, setGuest] = useState(false);
  const [authError, setAuthError] = useState("");

  // Address, date & slot in Step 1
  const [addr, setAddr] = useState<PickedAddress | null>(null);
  const localityId: number | "" = addr?.locality_id ?? "";
  const [instructions, setInstructions] = useState("");

  const today = useMemo(() => istDateString(), []);
  const dates = useMemo(() => Array.from({ length: Math.min(policy.bookingWindowDays, 30) }, (_, i) => addDays(today, i)), [today, policy.bookingWindowDays]);
  const [date, setDate] = useState<string>("");
  const [slotState, setSlotState] = useState<{ key: string; slots: Slot[] } | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState("");
  const [chosen, setChosen] = useState<{ key: string; minute: number } | null>(null);

  const [coupon, setCoupon] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("advance");
  const [accept, setAccept] = useState(false);
  const [policySheetOpen, setPolicySheetOpen] = useState(false);
  const [timeSheetOpen, setTimeSheetOpen] = useState(false);
  const [honeypot, setHoneypot] = useState("");

  const [serverQuote, setServerQuote] = useState<Quote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [paymentPhase, setPaymentPhase] = useState<"opening" | "verifying" | "redirecting">("opening");
  const [submitError, setSubmitError] = useState("");
  const idemKey = useRef<string>("");
  const createdBookingRef = useRef<{
    token: string;
    code: string;
    coupon: string;
    paymentMode: PaymentMode;
    totalPaise: number;
  } | null>(null);
  const checkoutTracked = useRef(false);
  const draftKey = `vsh_booking_draft:${design.slug}`;

  useEffect(() => {
    if (step >= 1) preloadRazorpay();
  }, [step]);

  function saveBookingDraft() {
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          step: 2,
          selections,
          hands,
          side,
          coverage,
          addons,
          people,
          special,
          addr,
          date,
          chosen,
          instructions,
          coupon,
          appliedCoupon,
          accept,
          savedAt: Date.now(),
        }),
      );
    } catch {
      /* ignore storage quota failures */
    }
  }

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const sp = new URLSearchParams(window.location.search);
        const err = sp.get("auth_message") || sp.get("auth_error");
        if (err) {
          setAuthError(
            err === "cancelled"
              ? "Google sign-in was cancelled. Try again, sign in with email, or continue with just your details."
              : err === "session_expired"
                ? "Sign-in expired. Please try again."
                : err,
          );
          sp.delete("auth_error");
          sp.delete("auth_message");
          const clean = `${window.location.pathname}${sp.size ? `?${sp}` : ""}`;
          window.history.replaceState(null, "", clean);
        }
        const raw = sessionStorage.getItem(draftKey);
        if (raw) {
          sessionStorage.removeItem(draftKey);
          const d = JSON.parse(raw) as {
            step?: number;
            selections?: QuoteSelection[];
            hands?: string;
            side?: string;
            coverage?: string;
            addons?: string[];
            people?: number;
            special?: string;
            addr?: PickedAddress | null;
            date?: string;
            chosen?: { key: string; minute: number } | null;
            instructions?: string;
            coupon?: string;
            appliedCoupon?: string;
            accept?: boolean;
            savedAt?: number;
          };
          if (d.savedAt && Date.now() - d.savedAt < 30 * 60_000) {
            if (Array.isArray(d.selections) && d.selections.length > 0) setSelections(d.selections);
            if (typeof d.hands === "string") setHands(d.hands);
            if (typeof d.side === "string") setSide(d.side);
            if (typeof d.coverage === "string") setCoverage(d.coverage);
            if (Array.isArray(d.addons)) setAddons(d.addons);
            if (typeof d.people === "number") setPeople(d.people);
            if (typeof d.special === "string") setSpecial(d.special);
            if (d.addr) setAddr(d.addr);
            if (typeof d.date === "string") setDate(d.date);
            if (d.chosen) setChosen(d.chosen);
            if (typeof d.instructions === "string") setInstructions(d.instructions);
            if (typeof d.coupon === "string") setCoupon(d.coupon);
            if (typeof d.appliedCoupon === "string") setAppliedCoupon(d.appliedCoupon);
            if (typeof d.accept === "boolean") setAccept(d.accept);
            if (typeof d.step === "number") setStep(Math.min(2, Math.max(0, d.step)));
          }
        }
      } catch {
        /* ignore draft restore failures */
      }
    });
    fetch("/api/account")
      .then((r) => r.json())
      .then((j) => {
        if (active && j.customer) setCustomer(j.customer);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [draftKey]);

  const top = useRef<HTMLDivElement>(null);

  const slotOptions = useMemo(
    () =>
      usePlacementMode
        ? { selections, people }
        : { hands, side: side || undefined, coverage: coverage || undefined, addons, people },
    [usePlacementMode, selections, hands, side, coverage, addons, people],
  );

  const options = useMemo(
    () => ({ ...slotOptions, paymentMode }),
    [slotOptions, paymentMode],
  );

  // Slots and the chosen time depend on placement/people options, NOT paymentMode.
  const slotKey = `${JSON.stringify(slotOptions)}|${localityId}|${date}`;
  const slots = slotState?.key === slotKey ? slotState.slots : null;
  const startMinute = chosen?.key === slotKey ? chosen.minute : null;
  const setStartMinute = (m: number | null) => setChosen(m == null ? null : { key: slotKey, minute: m });

  // Instant 0ms client-side price calculation from cached rules/rates; server still recomputes authoritatively on submit.
  const instantQuote = useMemo(() => {
    if (!pricingSettings) return null;
    try {
      return computeQuote(
        design,
        rules as PricingRule[],
        pricingSettings as Parameters<typeof computeQuote>[2],
        options,
        null,
        undefined,
        { rates: placementRates, bundles: bundleRules },
      );
    } catch {
      return null;
    }
  }, [design, rules, pricingSettings, options, placementRates, bundleRules]);

  const quote = appliedCoupon ? (serverQuote ?? instantQuote) : (instantQuote ?? serverQuote);

  useEffect(() => {
    if (step === 2 && !checkoutTracked.current) {
      checkoutTracked.current = true;
      trackMetaEvent("InitiateCheckout", {
        content_type: "product",
        content_ids: [design.slug],
        content_name: design.name,
        content_category: design.category_name,
        num_items: 1,
        value: (quote?.total_paise ?? design.base_price_paise) / 100,
        currency: "INR",
      });
    }
  }, [step, design.slug, design.name, design.category_name, design.base_price_paise, quote?.total_paise]);
  const isQuoteLoading = (!!appliedCoupon || !instantQuote) && quoteLoading;
  const activeQuoteError = !appliedCoupon && instantQuote ? "" : quoteError;

  // Fetch authoritative server quote when applying a coupon (or when instant pricingSettings aren't provided).
  useEffect(() => {
    if (!appliedCoupon && instantQuote) return;
    const ctrl = new AbortController();
    const delay = appliedCoupon ? 0 : 120;
    const t = setTimeout(async () => {
      setQuoteLoading(true);
      try {
        const res = await fetch("/api/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ designSlug: design.slug, options, couponCode: appliedCoupon || undefined }),
          signal: ctrl.signal,
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Could not price this selection");
        setServerQuote(json.quote);
        setQuoteError("");
      } catch (e) {
        if ((e as Error).name !== "AbortError") setQuoteError((e as Error).message);
      } finally {
        if (!ctrl.signal.aborted) setQuoteLoading(false);
      }
    }, delay);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [design.slug, options, appliedCoupon, instantQuote]);

  async function loadSlots(d: string) {
    if (!localityId) return;
    const key = `${JSON.stringify(slotOptions)}|${localityId}|${d}`;
    setSlotsLoading(true);
    setSlotsError("");
    try {
      const res = await fetch("/api/slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ designSlug: design.slug, options: slotOptions, localityId, date: d }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not load times");
      setSlotState({ key, slots: json.slots });
    } catch (e) {
      setSlotsError((e as Error).message);
      setSlotState({ key, slots: [] });
    } finally {
      setSlotsLoading(false);
    }
  }

  // Re-fetch available slots automatically if date & locality are already chosen and options change while on Step 2.
  useEffect(() => {
    if (step !== 1 || !localityId || !date || slotState?.key === slotKey) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSlotsLoading(true);
      setSlotsError("");
      try {
        const res = await fetch("/api/slots", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ designSlug: design.slug, options: slotOptions, localityId, date }),
          signal: ctrl.signal,
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Could not load times");
        setSlotState({ key: slotKey, slots: json.slots });
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setSlotsError((e as Error).message);
          setSlotState({ key: slotKey, slots: [] });
        }
      } finally {
        if (!ctrl.signal.aborted) setSlotsLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [step, localityId, date, slotState?.key, slotKey, design.slug, slotOptions]);

  const goto = (s: number) => {
    if (s < 2) {
      createdBookingRef.current = null;
      setSubmitError("");
    }
    setStep(s);
    requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  function validate(s: number): boolean {
    const e: Errors = {};
    if (s === 1) {
      if (!addr) e.locality = "Add or choose the address where the artist should come";
      else if (!date) e.date = "Choose a date";
      else if (startMinute == null) e.slot = "Choose a time";
    }
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"], [data-error="true"]')?.focus());
      return false;
    }
    return true;
  }

  const next = () => {
    if (!validate(step)) return;
    goto(Math.min(STEPS.length - 1, step + 1));
  };

  function handlePayClick() {
    if (!quote || startMinute == null || !localityId || !customer?.profile_complete) return;
    if (accept) {
      void submit(true);
      return;
    }
    setPolicySheetOpen(true);
  }

  async function submit(policyAccepted = accept) {
    if (!policyAccepted || !quote || startMinute == null || !localityId || !customer?.profile_complete) return;
    setSubmitting(true);
    setPaymentPhase("opening");
    setSubmitError("");
    const currentCoupon = quote.coupon?.applied ? appliedCoupon : "";
    try {
      let bookingToken: string;
      let bookingCode: string;
      let totalPaise: number;
      let prefetchedOrder: Parameters<typeof startBookingCheckout>[2] = undefined;

      const existing = createdBookingRef.current;
      if (existing && existing.coupon === currentCoupon && existing.paymentMode === paymentMode) {
        bookingToken = existing.token;
        bookingCode = existing.code;
        totalPaise = existing.totalPaise;
      } else {
        idemKey.current = newIdempotencyKey();
        const res = await fetch("/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": idemKey.current },
          body: JSON.stringify({
            designSlug: design.slug,
            options,
            couponCode: currentCoupon || undefined,
            specialRequirements: special,
            address: addr?.id
              ? { id: addr.id, line: addressText(addr), localityId, city: "Hyderabad", landmark: addr.landmark, instructions }
              : {
                  line: addr ? addressText(addr) : "",
                  localityId,
                  city: "Hyderabad",
                  landmark: addr?.landmark ?? "",
                  instructions,
                  house: addr?.house,
                  building: addr?.building,
                  formatted: addr?.formatted_address,
                  placeId: addr?.place_id ?? undefined,
                  lat: addr?.lat,
                  lng: addr?.lng,
                  label: addr?.label,
                  save: true,
                },
            date,
            startMinute,
            acceptPolicy: policyAccepted,
            website: honeypot,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          if (json.code === "slot_taken") {
            idemKey.current = "";
            createdBookingRef.current = null;
            setChosen(null);
            await loadSlots(date);
            goto(1);
            setErrors({ slot: json.error });
          }
          if (json.code === "auth_required") setCustomer(null);
          throw new Error(json.error ?? "Could not create the booking");
        }
        bookingToken = json.token;
        bookingCode = json.code;
        totalPaise = json.total_paise ?? quote.total_paise;
        prefetchedOrder = json.paymentOrder ?? undefined;
        createdBookingRef.current = {
          token: bookingToken,
          code: bookingCode,
          coupon: currentCoupon,
          paymentMode,
          totalPaise,
        };
        trackMetaEvent("AddPaymentInfo", {
          content_type: "product",
          content_ids: [design.slug],
          content_name: design.name,
          content_category: design.category_name,
          num_items: 1,
          value: (json.advance_paise ?? quote.advance_paise) / 100,
          currency: "INR",
        });
      }

      const outcome = await startBookingCheckout(bookingToken, setPaymentPhase, prefetchedOrder).catch(() => "cancelled" as const);
      if (outcome === "captured") {
        trackMetaPurchaseOnce(bookingCode, {
          content_type: "product",
          content_ids: [design.slug],
          content_name: design.name,
          content_category: design.category_name,
          num_items: 1,
          value: totalPaise / 100,
          currency: "INR",
        });
      }
      if (outcome === "captured" || outcome === "pending") {
        setPaymentPhase("redirecting");
        router.push("/booking/success");
      } else if (outcome === "manual") {
        setPaymentPhase("redirecting");
        router.push(`/booking/${bookingToken}?new=1`);
      } else {
        setSubmitting(false);
        setPaymentPhase("opening");
        setSubmitError(
          outcome === "cancelled"
            ? "You cancelled the payment. Your slot is reserved — click Pay below to try again."
            : outcome === "failed"
              ? "The payment did not go through. No money was taken. You can try again below."
              : outcome === "verify_failed"
                ? "We could not confirm your payment yet. If money was deducted, it will be confirmed automatically or refunded. You can also try again below."
                : "Online payment is unavailable right now. Please try again in a moment or contact support.",
        );
      }
    } catch (e) {
      setSubmitError((e as Error).message);
      setSubmitting(false);
    }
  }

  // Helpers for Grouped Two-Sided Tiers & Single Tiers
  const handOptions = useMemo(() => {
    const out: Array<{ value: string; label: string }> = [];
    for (const tier of TWO_SIDED_TIERS) {
      const fRate = rateByCode.get(tier.front);
      const bRate = rateByCode.get(tier.back);
      if (!fRate && !bRate) continue;
      const samplePrice = fRate?.price_paise ?? bRate?.price_paise ?? 0;
      const note =
        tier.key === "wrist"
          ? " (includes Palm)"
          : tier.key === "arm"
            ? " (includes Palm & Wrist)"
            : "";
      out.push({
        value: tier.key,
        label: `${tier.label}${note} · ${formatPaise(samplePrice)}/side`,
      });
    }
    const bridalArm = rateByCode.get("bridal_full_arm");
    if (bridalArm) {
      out.push({
        value: "bridal_full_arm",
        label: `${bridalArm.short_label || bridalArm.label || "Full Arm"} · ${formatPaise(bridalArm.price_paise)}`,
      });
    }
    return out;
  }, [rateByCode]);

  const feetOptions = useMemo(() => {
    const out: Array<{ value: string; label: string }> = [];
    for (const code of ["feet", "half_leg", "bridal_full_feet"] as const) {
      const rate = rateByCode.get(code);
      if (!rate) continue;
      const note = code === "half_leg" ? " (includes Feet)" : "";
      const baseLabel = rate.short_label || rate.label || code;
      const unitSuffix = rate.unit_mode === "per_side" ? "/side" : "";
      out.push({
        value: code,
        label: `${baseLabel}${note} · ${formatPaise(rate.price_paise)}${unitSuffix}`,
      });
    }
    return out;
  }, [rateByCode]);

  const selectedHandKey = useMemo(() => {
    if (selections.some((s) => s.placement === "bridal_full_arm")) return "bridal_full_arm";
    for (const tier of [...TWO_SIDED_TIERS].reverse()) {
      if (selections.some((s) => s.placement === tier.front || s.placement === tier.back)) return tier.key;
    }
    return "";
  }, [selections]);

  const selectedFeetKey = useMemo(() => {
    for (const code of ["half_leg", "feet", "bridal_full_feet"] as const) {
      if (selections.some((s) => s.placement === code)) return code;
    }
    return "";
  }, [selections]);

  function selectHandOption(nextKey: string) {
    setSelections((prev) => {
      const prevHands = prev.filter((s) => HAND_CODES.has(s.placement));
      const keptFeet = prev.filter((s) => !HAND_CODES.has(s.placement));

      if (!nextKey) {
        if (keptFeet.length > 0) return keptFeet;
        const firstFeet = feetOptions[0]?.value as PlacementCode | undefined;
        return firstFeet ? [{ placement: firstFeet, quantity: 1 }] : prev;
      }

      if (nextKey === "bridal_full_arm") {
        return [{ placement: "bridal_full_arm", quantity: 1 }, ...keptFeet];
      }

      const tier = TWO_SIDED_TIERS.find((t) => t.key === nextKey);
      if (!tier) return prev;

      const prevWasFront = prevHands.some((s) => s.placement.startsWith("front_"));
      const prevWasBack = prevHands.some((s) => s.placement.startsWith("back_"));
      const qty = Math.max(...prevHands.map((s) => s.quantity), 1);
      const nextHands: QuoteSelection[] = [];

      if (prevWasFront && prevWasBack) {
        if (rateByCode.has(tier.front)) nextHands.push({ placement: tier.front, quantity: qty });
        if (rateByCode.has(tier.back)) nextHands.push({ placement: tier.back, quantity: qty });
      } else if (prevWasBack && rateByCode.has(tier.back)) {
        nextHands.push({ placement: tier.back, quantity: qty });
      } else if (rateByCode.has(tier.front)) {
        nextHands.push({ placement: tier.front, quantity: qty });
      } else if (rateByCode.has(tier.back)) {
        nextHands.push({ placement: tier.back, quantity: qty });
      }

      return nextHands.length ? [...nextHands, ...keptFeet] : prev;
    });
  }

  function selectFeetOption(nextKey: string) {
    setSelections((prev) => {
      const prevFeet = prev.filter((s) => FEET_CODES.has(s.placement));
      const keptHands = prev.filter((s) => !FEET_CODES.has(s.placement));

      if (!nextKey) {
        if (keptHands.length > 0) return keptHands;
        const firstHand = handOptions[0];
        if (!firstHand) return prev;
        if (firstHand.value === "bridal_full_arm") return [{ placement: "bridal_full_arm", quantity: 1 }];
        const tier = TWO_SIDED_TIERS.find((t) => t.key === firstHand.value);
        if (!tier) return prev;
        const firstCode = rateByCode.has(tier.front) ? tier.front : tier.back;
        return [{ placement: firstCode, quantity: 1 }];
      }

      const nextCode = nextKey as PlacementCode;
      if (!rateByCode.has(nextCode)) return prev;
      const qty = nextCode === "bridal_full_feet" ? 1 : Math.max(...prevFeet.map((s) => s.quantity), 1);
      return [...keptHands, { placement: nextCode, quantity: qty }];
    });
  }

  function setTwoSidedMode(front: PlacementCode, back: PlacementCode, mode: "front" | "back" | "both", qty: number) {
    setSelections((prev) => {
      const rest = prev.filter((s) => s.placement !== front && s.placement !== back);
      const next: QuoteSelection[] = [...rest];
      if ((mode === "front" || mode === "both") && rateByCode.has(front)) next.push({ placement: front, quantity: qty });
      if ((mode === "back" || mode === "both") && rateByCode.has(back)) next.push({ placement: back, quantity: qty });
      return next.length ? next : prev;
    });
  }

  function setSingleQty(code: PlacementCode, qty: number) {
    setSelections((prev) => prev.map((s) => (s.placement === code ? { ...s, quantity: qty } : s)));
  }

  const art = previewArt(design);
  const locName = localities.find((l) => l.id === localityId)?.name;

  const Summary = (
    <aside className="card p-5" aria-label="Price summary">
      <div className="flex gap-3">
        <div className="w-16 flex-none overflow-hidden rounded-[6px] bg-blush/70">
          {design.photos?.length ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={design.photos[0]} alt="" className="aspect-square w-full object-cover" />
          ) : (
            <HandIllustration side={previewSide(design)} art={art} />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-rose-deep">{design.category_name}</p>
          <p className="font-display text-xl text-plum leading-tight">{design.name}</p>
          {design.artist_name && <p className="text-xs text-muted">by {design.artist_name}</p>}
        </div>
      </div>
      {quote ? (
        <>
          <ul className="mt-4 space-y-1.5 border-t hairline pt-4 text-sm">
            {quote.lines.map((l, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span className="text-muted">{l.label}</span>
                <span className={l.amount_paise < 0 ? "text-success" : ""}>
                  {l.amount_paise < 0 ? "−" : ""}
                  {formatPaise(Math.abs(l.amount_paise))}
                </span>
              </li>
            ))}
            {quote.tax_paise === 0 && (
              <li className="flex justify-between gap-3 text-muted">
                <span>Taxes</span>
                <span>Not applicable</span>
              </li>
            )}
          </ul>
          <div className="mt-3 flex items-baseline justify-between border-t hairline pt-3">
            <span className="font-semibold">
              Total{isQuoteLoading ? <span className="ml-2 text-xs font-normal text-muted">Updating…</span> : null}
            </span>
            <span className="text-xl font-semibold text-plum">{formatPaise(quote.total_paise)}</span>
          </div>
          <div className="mt-2 rounded-[var(--radius-sm)] bg-blush/70 p-3 text-sm">
            <div className="flex justify-between font-semibold">
              <span>{paymentMode === "full" ? "Pay online now (100%)" : "Advance to pay now"}</span>
              <span>{formatPaise(quote.advance_paise)}</span>
            </div>
            <div className="mt-0.5 flex justify-between text-muted">
              <span>Balance to the artist after work</span>
              <span>{quote.balance_paise > 0 ? formatPaise(quote.balance_paise) : "₹0 (Paid in full)"}</span>
            </div>
          </div>
        </>
      ) : (
        <p className="mt-4 text-sm text-muted">{activeQuoteError || "Calculating price…"}</p>
      )}
    </aside>
  );

  const radio = (group: string, value: string, set: (v: string) => void, allowed?: string[]) => (
    <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
      {byGroup(group)
        .filter((r) => !allowed || allowed.includes(r.code))
        .map((r) => (
          <button
            key={r.code}
            type="button"
            role="radio"
            aria-checked={value === r.code}
            onClick={() => set(r.code)}
            className={`option-card min-h-14 rounded-[var(--radius-sm)] border px-4 py-2.5 text-left ${
              value === r.code ? "border-plum bg-blush/60 shadow-[0_0_0_1.5px_var(--color-plum)]" : "hairline bg-white hover:border-rose"
            }`}
          >
            <span className="block font-semibold text-plum-ink">{isFeet && group === "hands" ? r.label.replace("hands", "feet").replace("hand", "foot") : r.label}</span>
            {r.description && <span className="block text-sm text-muted">{r.description}</span>}
          </button>
        ))}
    </div>
  );

  // Build available region chips cleanly in display order
  const singleCodes: PlacementCode[] = ["feet", "half_leg", "bridal_full_arm", "bridal_full_feet"].filter((c): c is PlacementCode =>
    rateByCode.has(c as PlacementCode),
  );

  return (
    <div className="container-v py-6 md:py-10" ref={top} style={{ scrollMarginTop: "calc(var(--header-h) + 8px)" }}>
      <Link href={`/designs/${design.slug}`} className="link text-sm">
        Back to design
      </Link>
      <h1 className="mt-2 text-4xl md:text-5xl">Book {design.name}</h1>

      <ol className="mt-5 flex gap-2" aria-label="Booking progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <button
              type="button"
              disabled={i > step}
              onClick={() => i < step && goto(i)}
              aria-current={i === step ? "step" : undefined}
              className="group w-full text-left disabled:cursor-default"
            >
              <span className={`block h-1.5 rounded-full transition-all duration-300 ease-[var(--ease-out-soft)] ${i <= step ? "bg-plum shadow-2xs" : "bg-[var(--color-line)] group-hover:bg-plum/30"}`} />
              <span className={`mt-1.5 block text-[11px] leading-tight sm:text-xs transition-colors duration-200 ${i === step ? "font-semibold text-plum" : i < step ? "font-medium text-plum/70" : "text-muted"}`}>
                Step {i + 1}: {s}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          {step === 0 && (
            <div className="space-y-8">
              {/* Compact Design Header Card (merged from former Step 0) */}
              <div className="card p-3.5 sm:p-4">
                <div className="flex items-center gap-3.5">
                  <div className="h-16 w-16 flex-none overflow-hidden rounded-[var(--radius-sm)] bg-blush/70">
                    {design.photos?.length ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={design.photos[0]} alt={design.name} className="h-full w-full object-cover" />
                    ) : (
                      <HandIllustration side={previewSide(design)} art={art} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-rose-deep">{design.category_name}</p>
                    <p className="truncate font-display text-2xl text-plum leading-tight">{design.name}</p>
                    {design.artist_name && (
                      <p className="text-xs text-muted">
                        With <strong className="text-plum-ink">{design.artist_name}</strong>
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPreview((v) => !v)}
                    className="btn btn-secondary btn-sm flex-none text-xs"
                  >
                    {showPreview ? "Hide photos" : "View photos"}
                  </button>
                </div>
                {showPreview && (
                  <div className="arch relative mt-4 h-[42svh] max-h-[420px] overflow-hidden bg-plum">
                    <DesignMedia name={design.name} slug={design.slug} region={design.region} photos={design.photos} videoUrl={design.video_url} assets={design.assets} custom={!!design.artist_name} className="absolute inset-0" />
                  </div>
                )}
              </div>

              {/* Part A: Customize Service (skipped for artist custom fixed-price packages) */}
              {design.pricing_mode === "custom" ? (
                <section aria-labelledby="s-service" className="space-y-4">
                  <div className="rounded-[var(--radius-md)] border border-plum/20 bg-blush/40 p-4 sm:p-5 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 id="s-service" className="text-xl sm:text-2xl text-plum">Artist custom package</h2>
                      <span className="text-xl font-semibold text-plum">{formatPaise(design.base_price_paise)}</span>
                    </div>
                    <p className="text-sm text-plum-ink/90 whitespace-pre-wrap">{design.description}</p>
                    {design.includes && (
                      <p className="text-xs text-muted">Includes: {design.includes}</p>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor="special">Special requirements (optional)</label>
                    <textarea id="special" className="input min-h-12" maxLength={500} value={special} onChange={(e) => setSpecial(e.target.value)} placeholder="Allergies, preferred henna cone…" />
                  </div>
                </section>
              ) : (
              <section aria-labelledby="s-service" className="space-y-5">
                <h2 id="s-service" className="text-2xl sm:text-3xl">Where &amp; how many hands</h2>

                {usePlacementMode ? (
                  <div className="space-y-5">
                    {/* 1. Coverage Dropdowns: Hands tier + Feet/Legs tier */}
                    <fieldset>
                      <legend className="text-sm font-semibold text-plum-ink">1. Select where to apply ({design.category_name})</legend>
                      <p className="mt-0.5 text-xs text-muted">
                        Choose your hand coverage, feet/leg coverage, or both. Higher coverage includes smaller areas.
                      </p>
                      <div className={`mt-3 grid gap-3 ${handOptions.length > 0 && feetOptions.length > 0 ? "sm:grid-cols-2" : "max-w-md"}`}>
                        {handOptions.length > 0 && (
                          <div className="space-y-1">
                            <label htmlFor="booking-hands-tier" className="block text-xs font-medium text-muted">
                              Hands
                            </label>
                            <CustomSelect
                              id="booking-hands-tier"
                              value={selectedHandKey}
                              onChange={selectHandOption}
                              options={[
                                ...(feetOptions.length > 0 ? [{ value: "", label: "Not selected" }] : []),
                                ...handOptions,
                              ]}
                            />
                          </div>
                        )}

                        {feetOptions.length > 0 && (
                          <div className="space-y-1">
                            <label htmlFor="booking-feet-tier" className="block text-xs font-medium text-muted">
                              Feet &amp; Legs
                            </label>
                            <CustomSelect
                              id="booking-feet-tier"
                              value={selectedFeetKey}
                              onChange={selectFeetOption}
                              options={[
                                ...(handOptions.length > 0 ? [{ value: "", label: "Not selected" }] : []),
                                ...feetOptions,
                              ]}
                            />
                          </div>
                        )}
                      </div>
                    </fieldset>

                    {/* 2. Per-Region Side & Quantity Dropdowns */}
                    <div className="space-y-3">
                      {TWO_SIDED_TIERS.map((tier) => {
                        const fRate = rateByCode.get(tier.front);
                        const bRate = rateByCode.get(tier.back);
                        if (!fRate && !bRate) return null;
                        const frontSel = selections.find((s) => s.placement === tier.front);
                        const backSel = selections.find((s) => s.placement === tier.back);
                        if (!frontSel && !backSel) return null;

                        const hasFront = !!frontSel;
                        const hasBack = !!backSel;
                        const handsQty = Math.max(frontSel?.quantity ?? 0, backSel?.quantity ?? 0, 1);
                        const sideMode: "front" | "back" | "both" = hasFront && hasBack ? "both" : hasFront ? "front" : "back";
                        const unitPaise = (frontSel ? fRate?.price_paise : bRate?.price_paise) ?? 0;
                        const totalSides = (hasFront ? 1 : 0) + (hasBack ? 1 : 0);
                        const tierTotal = (hasFront ? (fRate?.price_paise ?? 0) * handsQty : 0) + (hasBack ? (bRate?.price_paise ?? 0) * handsQty : 0);

                        return (
                          <div key={tier.key} className="rounded-[var(--radius-md)] border border-plum/25 bg-blush/35 p-4 space-y-3">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <p className="font-semibold text-plum-ink">
                                {tier.label}{" "}
                                <span className="text-xs font-normal text-muted">
                                  ({totalSides * handsQty} {totalSides * handsQty === 1 ? "side" : "sides"} × {formatPaise(unitPaise)})
                                </span>
                              </p>
                              <p className="text-base font-bold text-plum tabular-nums">{formatPaise(tierTotal)}</p>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label htmlFor={`side-${tier.key}`} className="block text-xs font-medium text-muted">
                                  Side
                                </label>
                                {fRate && bRate ? (
                                  <CustomSelect
                                    id={`side-${tier.key}`}
                                    value={sideMode}
                                    onChange={(v) => setTwoSidedMode(tier.front, tier.back, v as "front" | "back" | "both", handsQty)}
                                    menuMinWidth={160}
                                    triggerClassName="min-h-10"
                                    options={[
                                      { value: "front", label: "Front" },
                                      { value: "back", label: "Back" },
                                      { value: "both", label: "Front & Back" },
                                    ]}
                                  />
                                ) : (
                                  <p className="flex min-h-10 items-center rounded-[var(--radius-sm)] border hairline bg-white/70 px-3 text-sm text-muted">
                                    {fRate ? "Front only" : "Back only"}
                                  </p>
                                )}
                              </div>

                              <div className="space-y-1">
                                <label htmlFor={`hands-${tier.key}`} className="block text-xs font-medium text-muted">
                                  Number of hands
                                </label>
                                <CustomSelect
                                  id={`hands-${tier.key}`}
                                  value={String(handsQty)}
                                  onChange={(v) => setTwoSidedMode(tier.front, tier.back, sideMode, Number(v))}
                                  menuMinWidth={150}
                                  triggerClassName="min-h-10"
                                  options={[
                                    { value: "1", label: "1 Hand" },
                                    { value: "2", label: "2 Hands" },
                                  ]}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {singleCodes
                        .filter((code) => selections.some((s) => s.placement === code))
                        .map((code) => {
                          const rate = rateByCode.get(code)!;
                          const sel = selections.find((s) => s.placement === code)!;
                          const isLeg = code === "half_leg";
                          const isFoot = code === "feet";
                          if (rate.unit_mode !== "per_side") return null;
                          return (
                            <div key={code} className="rounded-[var(--radius-md)] border border-plum/25 bg-blush/35 p-4 space-y-2.5">
                              <div className="flex items-baseline justify-between gap-2">
                                <p className="font-semibold text-plum-ink">
                                  {rate.label || code}{" "}
                                  <span className="text-xs font-normal text-muted">
                                    ({sel.quantity} {sel.quantity === 1 ? "side" : "sides"} × {formatPaise(rate.price_paise)})
                                  </span>
                                </p>
                                <p className="text-base font-bold text-plum tabular-nums">{formatPaise(rate.price_paise * sel.quantity)}</p>
                              </div>
                              <div className="space-y-1">
                                <label htmlFor={`qty-${code}`} className="block text-xs font-medium text-muted">
                                  {isLeg ? "Number of legs" : isFoot ? "Number of feet" : "Count"}
                                </label>
                                <CustomSelect
                                  id={`qty-${code}`}
                                  value={String(sel.quantity)}
                                  onChange={(v) => setSingleQty(code, Number(v))}
                                  menuMinWidth={200}
                                  className="sm:max-w-xs"
                                  triggerClassName="min-h-10"
                                  options={[
                                    { value: "1", label: isLeg ? "1 Leg (1 side)" : isFoot ? "1 Foot (1 side)" : "1" },
                                    { value: "2", label: isLeg ? "Both Legs (2 sides)" : isFoot ? "Both Feet (2 sides)" : "2" },
                                  ]}
                                />
                              </div>
                            </div>
                          );
                        })}

                      {bundleRules
                        .filter((b) => b.active && b.required_placements.every((req: PlacementCode) => selections.some((s) => s.placement === req)))
                        .map((b) => (
                          <p key={b.id} className="rounded-[var(--radius-sm)] border border-plum/20 bg-blush/50 px-3.5 py-2 text-xs font-semibold text-plum">
                            Package applied: {b.label} — {formatPaise(b.bundle_price_paise)}
                          </p>
                        ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <fieldset>
                      <legend className="mb-2 font-semibold">{isFeet ? "Feet" : "Hands"}</legend>
                      {radio("hands", hands, setHands)}
                    </fieldset>
                    {!isFeet && sides.length > 1 && (
                      <fieldset>
                        <legend className="mb-2 font-semibold">Side</legend>
                        {radio("side", side, setSide, sides)}
                      </fieldset>
                    )}
                    {!isFeet && (
                      <fieldset>
                        <legend className="mb-2 font-semibold">Coverage</legend>
                        {radio("coverage", coverage, setCoverage)}
                      </fieldset>
                    )}
                    <fieldset>
                      <legend className="mb-2 font-semibold">Add-ons</legend>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {byGroup("addon")
                          .filter((r) => !(isFeet && r.code === "addon_feet"))
                          .map((r) => {
                            const on = addons.includes(r.code);
                            return (
                              <button
                                key={r.code}
                                type="button"
                                role="checkbox"
                                aria-checked={on}
                                onClick={() => setAddons((a) => (on ? a.filter((x) => x !== r.code) : [...a, r.code]))}
                                className={`option-card min-h-14 rounded-[var(--radius-sm)] border px-4 py-2.5 text-left ${on ? "border-plum bg-blush/60 shadow-[0_0_0_1.5px_var(--color-plum)]" : "hairline bg-white hover:border-rose"}`}
                              >
                                <span className="block font-semibold">{r.label}</span>
                                {r.description && <span className="block text-sm text-muted">{r.description}</span>}
                              </button>
                            );
                          })}
                      </div>
                    </fieldset>
                  </>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="field">
                    <label htmlFor="people">Number of people</label>
                    <div className="flex items-center gap-2">
                      <button type="button" className="btn btn-secondary w-12 px-0" onClick={() => setPeople((p) => Math.max(1, p - 1))} aria-label="Fewer people">−</button>
                      <input id="people" className="input text-center" inputMode="numeric" value={people} onChange={(e) => setPeople(Math.min(20, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)))} />
                      <button type="button" className="btn btn-secondary w-12 px-0" onClick={() => setPeople((p) => Math.min(20, p + 1))} aria-label="More people">+</button>
                    </div>
                    <p className="field-hint">Including you. Each person gets the selected areas.</p>
                  </div>
                  <div className="field">
                    <label htmlFor="special">Special requirements (optional)</label>
                    <textarea id="special" className="input min-h-12" maxLength={500} value={special} onChange={(e) => setSpecial(e.target.value)} placeholder="Allergies, preferred henna cone…" />
                  </div>
                </div>
              </section>
              )}
            </div>
          )}

          {step === 1 && (
            <section aria-labelledby="s-when-where" className="space-y-5">
              <h2 id="s-when-where" className="text-2xl sm:text-3xl">Address, date &amp; time</h2>
              <div className="max-w-xl">
                <AddressBook
                  signedIn={!!customer}
                  selected={addr}
                  invalid={!!errors.locality}
                  onSelect={(a) => {
                    if (a?.locality_id !== addr?.locality_id) {
                      setChosen(null);
                      setSlotState(null);
                    }
                    setAddr(a);
                    if (a?.instructions) setInstructions(a.instructions);
                  }}
                />
                {errors.locality && <p className="field-error mt-2">{errors.locality}</p>}
              </div>

              <p className="text-sm text-muted">
                All times are India Standard Time.{locName ? ` Showing available slots in ${locName}.` : ""}
              </p>

              <div className="scroller -mx-4 px-4 pb-1 sm:mx-0 sm:px-0" role="radiogroup" aria-label="Date" data-error={!!errors.date} tabIndex={errors.date ? -1 : undefined}>
                {dates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={date === d}
                    onClick={() => {
                      setDate(d);
                      setChosen(null);
                      setErrors((e) => ({ ...e, date: "", slot: "" }));
                      if (localityId) loadSlots(d);
                      setTimeSheetOpen(true);
                    }}
                    className={`date-pill flex h-[74px] w-[62px] flex-col items-center justify-center rounded-[var(--radius-sm)] border ${date === d ? "border-plum bg-plum text-ivory shadow-md scale-[1.03]" : "hairline bg-white hover:border-rose/60"}`}
                    aria-label={formatIstDateString(d, true)}
                  >
                    <span className="text-xs uppercase tracking-wide opacity-80">{WEEKDAY[istWeekday(d)]}</span>
                    <span className="text-xl font-bold leading-tight mt-0.5">{Number(d.slice(8))}</span>
                    <span className="text-[0.65rem] opacity-75 mt-0.5">{formatIstDateString(d).split(" ").slice(-1)[0]}</span>
                  </button>
                ))}
              </div>
              {errors.date && <p className="field-error mt-2">{errors.date}</p>}

              <div aria-live="polite" data-error={!!errors.slot} tabIndex={errors.slot ? -1 : undefined}>
                {!localityId ? (
                  <p className="text-muted">Add your address to see available start times in your area.</p>
                ) : !date ? (
                  <p className="text-muted">Pick a date to select your start time.</p>
                ) : startMinute != null ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-plum/25 bg-white px-4 py-3">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-muted">Selected timing</p>
                      <p className="font-semibold text-plum">
                        {formatIstDateString(date)} · {formatMinutes(startMinute)} IST
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary text-xs sm:text-sm"
                      onClick={() => {
                        if (localityId && slotState?.key !== slotKey) loadSlots(date);
                        setTimeSheetOpen(true);
                      }}
                    >
                      Change time
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary w-full justify-between"
                    onClick={() => {
                      if (localityId && slotState?.key !== slotKey) loadSlots(date);
                      setTimeSheetOpen(true);
                    }}
                  >
                    <span>Select timing for {formatIstDateString(date)}</span>
                    <span className="text-xs text-muted">Tap to choose</span>
                  </button>
                )}
                {errors.slot && <p className="field-error mt-2">{errors.slot}</p>}
              </div>
            </section>
          )}

          {step === 2 && quote && !customer && (
            <section aria-labelledby="s4a" className="space-y-4">
              <h2 id="s4a" className="text-3xl">Checkout</h2>
              {guest ? (
                <QuickProfile
                  guest
                  customer={{ id: "", name: "", phone: null, email: null, gender: null, address_line: null, locality_id: null, landmark: null, profile_complete: false }}
                  onSaved={(c) => setCustomer(c)}
                />
              ) : (
                <SignInCard
                  designSlug={design.slug}
                  googleEnabled={googleEnabled}
                  initialError={authError}
                  onBeforeGoogleRedirect={saveBookingDraft}
                  onSignedIn={(c) => setCustomer(c)}
                  onGuest={() => setGuest(true)}
                />
              )}
            </section>
          )}
          {step === 2 && quote && customer && !customer.profile_complete && (
            <section aria-labelledby="s4b" className="space-y-4">
              <h2 id="s4b" className="text-3xl">Checkout</h2>
              <QuickProfile customer={customer} onSaved={(c) => setCustomer(c)} />
            </section>
          )}
          {step === 2 && quote && customer?.profile_complete && (
            <section aria-labelledby="s4" className="space-y-5">
              <h2 id="s4" className="text-3xl">Review and pay</h2>
              <dl className="card divide-y divide-[var(--color-line)]">
                {[
                  ["Design", design.name],
                  [
                    "Package",
                    (quote.options.selections?.length
                      ? quote.lines
                          .filter((l) => l.kind === "design" || l.kind === "option")
                          .map((l) => l.label)
                          .join(" + ")
                      : quote.lines[0].label.split(" — ")[1] || quote.lines[0].label) +
                      (quote.options.people > 1 ? `, ${quote.options.people} people` : ""),
                  ],
                  [
                    "Artist",
                    design.artist_name
                      ? `Booked directly with ${design.artist_name}`
                      : "Assigned from artists available in your area. You’ll see their name once they confirm.",
                  ],
                  ["Date and time", startMinute != null ? `${formatIstDateString(date, true)}, ${formatMinutes(startMinute)} IST` : "—"],
                  ["Address", addr ? `${addressText(addr)}${addr.landmark ? ` (near ${addr.landmark})` : ""}` : "—"],
                  ["Contact", `${customer.name}, ${customer.phone ?? ""}`],
                ].map(([k, v]) => (
                  <div key={k} className="grid gap-1 p-4 sm:grid-cols-[140px_1fr]">
                    <dt className="text-sm text-muted">{k}</dt>
                    <dd className="text-sm">{v}</dd>
                  </div>
                ))}
              </dl>

              <p className="-mt-2 flex flex-wrap gap-3 text-sm">
                <button type="button" className="link" onClick={() => goto(0)}>Edit customization</button>
                <span aria-hidden className="text-muted">·</span>
                <button type="button" className="link" onClick={() => goto(1)}>Edit address or time</button>
              </p>
              <div className="field">
                <label htmlFor="instructions">Instructions for the artist (optional)</label>
                <input id="instructions" className="input" value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Gate number, parking, floor" />
              </div>
              <div className="hidden" aria-hidden>
                <label htmlFor="website">Website</label>
                <input id="website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
              </div>
              <p className="text-xs text-muted">
                Signed in as {customer.email ?? customer.phone}.{" "}
                <button type="button" className="link" onClick={() => setCustomer({ ...customer, profile_complete: false })}>Edit details</button>
              </p>
              <div className="field max-w-sm">
                <label htmlFor="coupon">Discount code</label>
                <div className="flex gap-2">
                  <input id="coupon" className="input uppercase" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} maxLength={30} disabled={isQuoteLoading} />
                  <button type="button" className="btn btn-secondary" onClick={() => setAppliedCoupon(coupon.trim())} disabled={isQuoteLoading || !coupon.trim()}>
                    {isQuoteLoading && appliedCoupon ? "Applying…" : "Apply"}
                  </button>
                  {appliedCoupon && (
                    <button
                      type="button"
                      className="btn btn-ghost text-xs"
                      disabled={isQuoteLoading}
                      onClick={() => {
                        setCoupon("");
                        setAppliedCoupon("");
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
                {quote.coupon && <p className={quote.coupon.applied ? "text-sm text-success" : "field-error"}>{quote.coupon.message}</p>}
              </div>

              <div className="space-y-2">
                <p className="text-sm font-semibold text-plum-ink">Payment option</p>
                <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Payment option">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={paymentMode === "advance"}
                    onClick={() => {
                      if (paymentMode !== "advance") {
                        idemKey.current = "";
                        setPaymentMode("advance");
                      }
                    }}
                    className={`option-card rounded-[var(--radius-md)] border p-3 text-left transition-all sm:p-4 ${
                      paymentMode === "advance"
                        ? "border-plum bg-blush/60 shadow-[0_0_0_1.5px_var(--color-plum)]"
                        : "hairline bg-white hover:border-rose"
                    }`}
                  >
                    <p className="text-sm font-semibold text-plum-ink sm:text-base">{policy.advancePercent}% Advance</p>
                    <p className="mt-0.5 text-xs text-muted">{100 - policy.advancePercent}% after work</p>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={paymentMode === "full"}
                    onClick={() => {
                      if (paymentMode !== "full") {
                        idemKey.current = "";
                        setPaymentMode("full");
                      }
                    }}
                    className={`option-card relative rounded-[var(--radius-md)] border p-3 text-left transition-all sm:p-4 ${
                      paymentMode === "full"
                        ? "border-plum bg-blush/70 shadow-[0_0_0_1.5px_var(--color-plum)]"
                        : "border-gold/60 bg-gradient-to-br from-blush/40 to-ivory hover:border-plum"
                    }`}
                  >
                    <span className="inline-flex items-center rounded-full bg-plum px-2 py-0.5 text-[10px] font-semibold text-ivory">
                      Save {FULL_PAYMENT_DISCOUNT_PERCENT}%
                    </span>
                    <p className="mt-1 text-sm font-semibold text-plum-ink sm:text-base">Full Payment</p>
                    <p className="mt-0.5 text-xs text-muted">Instant {FULL_PAYMENT_DISCOUNT_PERCENT}% off</p>
                  </button>
                </div>
              </div>

              {quote && (
                <div className="rounded-[var(--radius-md)] border hairline bg-white/80 p-4 space-y-2.5 text-sm">
                  <p className="font-semibold text-plum-ink">Price breakdown</p>
                  <ul className="space-y-1.5 border-t hairline pt-2.5">
                    {quote.lines.map((l, i) => (
                      <li key={i} className="flex justify-between gap-3">
                        <span className="text-muted">{l.label}</span>
                        <span className={l.amount_paise < 0 ? "text-success font-medium" : ""}>
                          {l.amount_paise < 0 ? "−" : ""}
                          {formatPaise(Math.abs(l.amount_paise))}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-baseline justify-between border-t hairline pt-2.5">
                    <span className="font-semibold text-plum-ink">Total</span>
                    <span className="text-lg font-semibold text-plum">{formatPaise(quote.total_paise)}</span>
                  </div>
                  <div className="rounded-[var(--radius-sm)] bg-blush/70 p-3 space-y-1">
                    <div className="flex justify-between font-semibold text-plum">
                      <span>{paymentMode === "full" ? "Pay online now (100%)" : `Advance to pay now (${policy.advancePercent}%)`}</span>
                      <span>{formatPaise(quote.advance_paise)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-muted">
                      <span>Balance to the artist after work</span>
                      <span>{quote.balance_paise > 0 ? formatPaise(quote.balance_paise) : "₹0 (Paid in full)"}</span>
                    </div>
                  </div>
                </div>
              )}

              {submitError && <p className="field-error" role="alert">{submitError}</p>}
            </section>
          )}

          <TimeSlotSheet
            open={timeSheetOpen}
            onClose={() => setTimeSheetOpen(false)}
            date={date}
            localityId={localityId}
            locName={locName}
            slots={slots}
            slotsLoading={slotsLoading}
            slotsError={slotsError}
            selectedMinute={startMinute}
            onSelectMinute={(m) => {
              setStartMinute(m);
              setErrors((e) => ({ ...e, slot: "" }));
              setTimeSheetOpen(false);
            }}
          />

          <PolicySheet
            open={policySheetOpen}
            onClose={() => setPolicySheetOpen(false)}
            onAcceptAndPay={() => {
              setPolicySheetOpen(false);
              setAccept(true);
              void submit(true);
            }}
            payAmountPaise={quote?.advance_paise ?? 0}
            advancePercent={policy.advancePercent}
            fullRefundHours={policy.fullRefundHours}
            partialRefundHours={policy.partialRefundHours}
            partialRefundPercent={policy.partialRefundPercent}
            holdMinutes={policy.holdMinutes}
            isFullPayment={paymentMode === "full"}
          />

          <div className="sticky bottom-0 z-20 -mx-4 mt-8 flex flex-wrap items-center gap-2.5 border-t hairline bg-ivory/95 px-4 py-3 backdrop-blur-md sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
            {step > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => goto(step - 1)}>
                Back
              </button>
            )}
            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              {quote && <span className="text-sm font-semibold text-plum lg:hidden">{formatPaise(quote.total_paise)}</span>}
              {step === 0 ? (
                <>
                  <AddToCartButton
                    design={design}
                    options={options}
                    specialRequirements={special}
                    variant="ghost"
                    className="hidden sm:inline-flex text-xs sm:text-sm"
                  />
                  <button type="button" className="btn btn-primary" onClick={next} disabled={!quote}>
                    Continue
                  </button>
                </>
              ) : step === 1 ? (
                <button type="button" className="btn btn-primary" onClick={next} disabled={!quote}>
                  Continue to checkout
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={handlePayClick} disabled={submitting || !quote || !customer?.profile_complete || !addr}>
                  {submitting
                    ? paymentPhase === "verifying"
                      ? "Confirming payment…"
                      : paymentPhase === "redirecting"
                        ? "Opening your booking…"
                        : "Opening secure payment…"
                    : paymentMode === "full"
                      ? `Pay ${quote ? formatPaise(quote.advance_paise) : ""} (5% off)`
                      : `Pay ${quote ? formatPaise(quote.advance_paise) : ""} advance`}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="hidden lg:block">
          <div className="sticky" style={{ top: "calc(var(--header-h) + 16px)" }}>
            {Summary}
          </div>
        </div>
        <details className="lg:hidden card p-0 order-first">
          <summary className="flex cursor-pointer items-center justify-between p-4 text-sm font-semibold">
            <span>Price summary</span>
            <span className="text-plum">{quote ? formatPaise(quote.total_paise) : "…"}</span>
          </summary>
          <div className="border-t hairline">{Summary}</div>
        </details>
      </div>
    </div>
  );
}
