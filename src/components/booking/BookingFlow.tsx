"use client";

import Link from "next/link";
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
  Quote,
  QuoteSelection,
} from "@/lib/pricing";
import { activeRatesForDesign, allowedSides, defaultSelectionsForDesign } from "@/lib/pricing";
import { CustomerLite, QuickProfile, SignInCard } from "./CheckoutAccount";
import { AddressBook } from "@/components/address/AddressBook";
import { addressText, type PickedAddress } from "@/components/address/AddressPicker";
import { payForBooking } from "@/lib/one-eighty/pay-booking";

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

interface Props {
  design: StudioDesign;
  rules: RuleLite[];
  placementRates?: CategoryPlacementRate[];
  bundleRules?: CategoryBundleRule[];
  localities: { id: number; name: string }[];
  policy: Policy;
  googleEnabled?: boolean;
}

interface Slot {
  start_minute: number;
  available: boolean;
  reason?: string;
}

const STEPS = ["Customize & schedule", "Checkout"] as const;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const TWO_SIDED_TIERS = [
  { key: "palm", label: "Palm", front: "front_palm" as PlacementCode, back: "back_palm" as PlacementCode },
  { key: "wrist", label: "Wrist", front: "front_wrist" as PlacementCode, back: "back_wrist" as PlacementCode },
  { key: "arm", label: "Arm", front: "front_arm" as PlacementCode, back: "back_arm" as PlacementCode },
] as const;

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
  const [accept, setAccept] = useState(false);
  const [honeypot, setHoneypot] = useState("");

  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const idemKey = useRef<string>("");
  const draftKey = `vsh_booking_draft:${design.slug}`;

  function saveBookingDraft() {
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          step: 1,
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
            if (typeof d.step === "number") setStep(Math.min(1, Math.max(0, d.step)));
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

  const options = useMemo(
    () =>
      usePlacementMode
        ? { selections, people }
        : { hands, side: side || undefined, coverage: coverage || undefined, addons, people },
    [usePlacementMode, selections, hands, side, coverage, addons, people],
  );

  // Slots and the chosen time are only valid for the exact options, locality and date they were fetched for.
  const slotKey = `${JSON.stringify(options)}|${localityId}|${date}`;
  const slots = slotState?.key === slotKey ? slotState.slots : null;
  const startMinute = chosen?.key === slotKey ? chosen.minute : null;
  const setStartMinute = (m: number | null) => setChosen(m == null ? null : { key: slotKey, minute: m });

  // Server-calculated quote — prices are never computed in the browser.
  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ designSlug: design.slug, options, couponCode: appliedCoupon || undefined }),
          signal: ctrl.signal,
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Could not price this selection");
        setQuote(json.quote);
        setQuoteError("");
      } catch (e) {
        if ((e as Error).name !== "AbortError") setQuoteError((e as Error).message);
      }
    }, 150);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [design.slug, options, appliedCoupon]);

  async function loadSlots(d: string) {
    if (!localityId) return;
    const key = `${JSON.stringify(options)}|${localityId}|${d}`;
    setSlotsLoading(true);
    setSlotsError("");
    try {
      const res = await fetch("/api/slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ designSlug: design.slug, options, localityId, date: d }),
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

  // Re-fetch available slots automatically if date & locality are already chosen and options change while on Step 0.
  useEffect(() => {
    if (step !== 0 || !localityId || !date || slotState?.key === slotKey) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSlotsLoading(true);
      setSlotsError("");
      try {
        const res = await fetch("/api/slots", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ designSlug: design.slug, options, localityId, date }),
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
  }, [step, localityId, date, slotState?.key, slotKey, design.slug, options]);

  const goto = (s: number) => {
    setStep(s);
    requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  function validate(s: number): boolean {
    const e: Errors = {};
    if (s === 0) {
      if (!addr) e.locality = "Add or choose the address where the artist should come";
      else if (!date) e.date = "Choose a date";
      else if (startMinute == null) e.slot = "Choose a time";
    }
    if (s === 1 && !accept) e.accept = "Please accept the cancellation and refund policy";
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"], [data-error="true"]')?.focus());
      return false;
    }
    return true;
  }

  const next = () => {
    if (!validate(step)) return;
    goto(1);
  };

  async function submit() {
    if (!validate(1) || !quote || startMinute == null || !localityId || !customer?.profile_complete) return;
    setSubmitting(true);
    setSubmitError("");
    if (!idemKey.current) idemKey.current = newIdempotencyKey();
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idemKey.current },
        body: JSON.stringify({
          designSlug: design.slug,
          options,
          couponCode: appliedCoupon || undefined,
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
          acceptPolicy: accept,
          website: honeypot,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.code === "slot_taken") {
          idemKey.current = "";
          setChosen(null);
          await loadSlots(date);
          goto(0);
          setErrors({ slot: json.error });
        }
        if (json.code === "auth_required") setCustomer(null);
        throw new Error(json.error ?? "Could not create the booking");
      }
      const outcome = await payForBooking(json.token);
      router.push(`/booking/${json.token}?new=1${outcome === "captured" ? "" : "&pay=retry"}`);
    } catch (e) {
      setSubmitError((e as Error).message);
      setSubmitting(false);
    }
  }

  // Helpers for Grouped Two-Sided Tiers & Single Tiers
  function toggleTwoSidedTier(front: PlacementCode, back: PlacementCode) {
    setSelections((prev) => {
      const hasAny = prev.some((s) => s.placement === front || s.placement === back);
      if (hasAny) {
        const nextList = prev.filter((s) => s.placement !== front && s.placement !== back);
        return nextList.length ? nextList : prev;
      }
      const firstAvail = rateByCode.has(front) ? front : back;
      return [...prev, { placement: firstAvail, quantity: 1 }];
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

  function toggleSingleCode(code: PlacementCode) {
    setSelections((prev) => {
      if (prev.some((s) => s.placement === code)) {
        return prev.length > 1 ? prev.filter((s) => s.placement !== code) : prev;
      }
      return [...prev, { placement: code, quantity: 1 }];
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
            <span className="font-semibold">Total</span>
            <span className="text-xl font-semibold text-plum">{formatPaise(quote.total_paise)}</span>
          </div>
          <div className="mt-2 rounded-[var(--radius-sm)] bg-blush/70 p-3 text-sm">
            <div className="flex justify-between font-semibold">
              <span>Advance to pay now</span>
              <span>{formatPaise(quote.advance_paise)}</span>
            </div>
            <div className="mt-0.5 flex justify-between text-muted">
              <span>Balance to the artist at booking</span>
              <span>{formatPaise(quote.balance_paise)}</span>
            </div>
          </div>
        </>
      ) : (
        <p className="mt-4 text-sm text-muted">{quoteError || "Calculating price…"}</p>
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
              <span className={`mt-1.5 block text-xs transition-colors duration-200 ${i === step ? "font-semibold text-plum" : i < step ? "font-medium text-plum/70" : "text-muted"}`}>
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
                        With <strong className="text-plum-ink">{design.artist_name}</strong> — available times shown below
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

              {/* Part A: Customize Service (Area Chips -> Front/Back Chips + Number of Hands/People) */}
              <section aria-labelledby="s-service" className="space-y-5">
                <h2 id="s-service" className="text-2xl sm:text-3xl">Where &amp; how many hands</h2>

                {usePlacementMode ? (
                  <div className="space-y-5">
                    {/* 1. Applying Region Chips */}
                    <fieldset>
                      <legend className="text-sm font-semibold text-plum-ink">1. Select where to apply ({design.category_name})</legend>
                      <p className="mt-0.5 text-xs text-muted">Tap one or more areas below to customize sides and hands.</p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {TWO_SIDED_TIERS.map((tier) => {
                          const fRate = rateByCode.get(tier.front);
                          const bRate = rateByCode.get(tier.back);
                          if (!fRate && !bRate) return null;
                          const samplePrice = fRate?.price_paise ?? bRate?.price_paise ?? 0;
                          const isOn = selections.some((s) => s.placement === tier.front || s.placement === tier.back);
                          return (
                            <button
                              key={tier.key}
                              type="button"
                              aria-pressed={isOn}
                              onClick={() => toggleTwoSidedTier(tier.front, tier.back)}
                              className={`chip cursor-pointer text-sm ${isOn ? "!border-plum !bg-plum !text-ivory font-semibold shadow-xs" : "bg-white hover:border-rose"}`}
                            >
                              {tier.label} · {formatPaise(samplePrice)}/side
                            </button>
                          );
                        })}
                        {singleCodes.map((code) => {
                          const rate = rateByCode.get(code)!;
                          const isOn = selections.some((s) => s.placement === code);
                          return (
                            <button
                              key={code}
                              type="button"
                              aria-pressed={isOn}
                              onClick={() => toggleSingleCode(code)}
                              className={`chip cursor-pointer text-sm ${isOn ? "!border-plum !bg-plum !text-ivory font-semibold shadow-xs" : "bg-white hover:border-rose"}`}
                            >
                              {rate.short_label || rate.label || code} · {formatPaise(rate.price_paise)}
                              {rate.unit_mode === "per_side" ? "/side" : ""}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>

                    {/* 2. Per-Region Front/Back Chips + Number of Hands */}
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

                            <div className="flex flex-wrap items-center gap-4">
                              {fRate && bRate ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-medium text-muted mr-1">Side:</span>
                                  {(
                                    [
                                      ["front", "Front"],
                                      ["back", "Back"],
                                      ["both", "Front & Back"],
                                    ] as const
                                  ).map(([modeKey, label]) => (
                                    <button
                                      key={modeKey}
                                      type="button"
                                      onClick={() => setTwoSidedMode(tier.front, tier.back, modeKey, handsQty)}
                                      className={`chip chip-sm text-xs ${
                                        sideMode === modeKey ? "!border-plum !bg-plum !text-ivory font-semibold" : "bg-white"
                                      }`}
                                    >
                                      {label}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-xs text-muted">{fRate ? "Front only" : "Back only"}</span>
                              )}

                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-medium text-muted mr-1">Number of hands:</span>
                                {[1, 2].map((n) => (
                                  <button
                                    key={n}
                                    type="button"
                                    onClick={() => setTwoSidedMode(tier.front, tier.back, sideMode, n)}
                                    className={`chip chip-sm text-xs ${
                                      handsQty === n ? "!border-plum !bg-plum !text-ivory font-semibold" : "bg-white"
                                    }`}
                                  >
                                    {n === 1 ? "1 Hand" : "2 Hands"}
                                  </button>
                                ))}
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
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-medium text-muted mr-1">{isLeg ? "Legs:" : isFoot ? "Feet:" : "Count:"}</span>
                                {[1, 2].map((n) => (
                                  <button
                                    key={n}
                                    type="button"
                                    onClick={() => setSingleQty(code, n)}
                                    className={`chip chip-sm text-xs ${
                                      sel.quantity === n ? "!border-plum !bg-plum !text-ivory font-semibold" : "bg-white"
                                    }`}
                                  >
                                    {n === 1 ? (isLeg ? "1 Leg (1 side)" : "1 Foot (1 side)") : (isLeg ? "Both Legs (2 sides)" : "Both Feet (2 sides)")}
                                  </button>
                                ))}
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

              {/* Part B: When & where (in the same Step 1) */}
              <section aria-labelledby="s-when-where" className="border-t hairline pt-6 space-y-5">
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
                        if (localityId) loadSlots(d);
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

                <div aria-live="polite">
                  {!localityId ? (
                    <p className="text-muted">Add your address to see available start times in your area.</p>
                  ) : !date ? (
                    <p className="text-muted">Pick a date to see available times.</p>
                  ) : slotsLoading ? (
                    <div className="flex items-center gap-2 text-muted" role="status">
                      <span className="btn-spinner" aria-hidden="true" />
                      <span>Checking artist availability…</span>
                    </div>
                  ) : slotsError ? (
                    <p className="field-error">{slotsError}</p>
                  ) : slots && slots.some((s) => s.available) ? (
                    <div className="animate-fade-slide-up">
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Start time" data-error={!!errors.slot} tabIndex={errors.slot ? -1 : undefined}>
                        {slots
                          .filter((s) => s.reason !== "past")
                          .map((s) => (
                            <button
                              key={s.start_minute}
                              type="button"
                              role="radio"
                              aria-checked={startMinute === s.start_minute}
                              disabled={!s.available}
                              onClick={() => setStartMinute(s.start_minute)}
                              className={`h-12 rounded-[var(--radius-sm)] border text-sm font-semibold transition-all duration-150 ease-[var(--ease-spring)] disabled:cursor-not-allowed disabled:border-transparent disabled:bg-blush/40 disabled:text-muted disabled:line-through ${
                                startMinute === s.start_minute ? "border-plum bg-plum text-ivory shadow-sm scale-[1.02]" : "hairline bg-white hover:border-rose hover:-translate-y-0.5 active:scale-95"
                              }`}
                            >
                              {formatMinutes(s.start_minute)}
                            </button>
                          ))}
                      </div>
                      <p className="mt-2 text-xs text-muted">Crossed-out times are already booked or outside artist hours.</p>
                    </div>
                  ) : (
                    <div className="card animate-fade-slide-up p-5">
                      <p className="font-semibold text-plum">No artist is available on this date for your area.</p>
                      <p className="mt-1 text-sm text-muted">Try another date, or <Link href="/contact" className="link">contact us</Link> and we’ll try to arrange one.</p>
                    </div>
                  )}
                  {errors.slot && <p className="field-error mt-2">{errors.slot}</p>}
                </div>
              </section>
            </div>
          )}

          {step === 1 && quote && !customer && (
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
          {step === 1 && quote && customer && !customer.profile_complete && (
            <section aria-labelledby="s4b" className="space-y-4">
              <h2 id="s4b" className="text-3xl">Checkout</h2>
              <QuickProfile customer={customer} onSaved={(c) => setCustomer(c)} />
            </section>
          )}
          {step === 1 && quote && customer?.profile_complete && (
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

              <p className="-mt-2 text-sm">
                <button type="button" className="link" onClick={() => goto(0)}>Edit customization, address or time</button>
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
                  <input id="coupon" className="input uppercase" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} maxLength={30} />
                  <button type="button" className="btn btn-secondary" onClick={() => setAppliedCoupon(coupon.trim())} disabled={!coupon.trim()}>
                    Apply
                  </button>
                </div>
                {quote.coupon && <p className={quote.coupon.applied ? "text-sm text-success" : "field-error"}>{quote.coupon.message}</p>}
              </div>

              <div className="rounded-[var(--radius-md)] border hairline bg-blush/40 p-4 text-sm">
                <h3 className="font-sans text-base font-semibold text-plum-ink">Cancellation and refund policy</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
                  <li>You pay an advance of {policy.advancePercent}% now; the balance is paid to the artist at your booking.</li>
                  <li>Cancel {policy.fullRefundHours}+ hours before the start time for a full refund of the advance.</li>
                  <li>Cancel {policy.partialRefundHours}–{policy.fullRefundHours} hours before for a {policy.partialRefundPercent}% refund of the advance.</li>
                  <li>Cancellations within {policy.partialRefundHours} hours are not refundable.</li>
                  <li>If we cannot confirm an artist, you receive a full refund.</li>
                  <li>Unpaid bookings are released after {policy.holdMinutes} minutes.</li>
                </ul>
                <Link href="/cancellation-refund" className="link mt-2 inline-block" target="_blank">
                  Read the full policy
                </Link>
                <label className="mt-3 flex items-start gap-3">
                  <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--color-plum)]" checked={accept} onChange={(e) => setAccept(e.target.checked)} aria-invalid={!!errors.accept} />
                  <span>I have read and accept the cancellation and refund policy and the <Link href="/terms" className="link" target="_blank">terms</Link>.</span>
                </label>
                {errors.accept && <p className="field-error mt-1">{errors.accept}</p>}
              </div>
              {submitError && <p className="field-error" role="alert">{submitError}</p>}
            </section>
          )}

          <div className="sticky bottom-0 z-20 -mx-4 mt-8 flex items-center gap-3 border-t hairline bg-ivory/95 px-4 py-3 backdrop-blur-md sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
            {step > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => goto(0)}>
                Back
              </button>
            )}
            <div className="ml-auto flex items-center gap-3">
              {quote && <span className="text-sm font-semibold text-plum lg:hidden">{formatPaise(quote.total_paise)}</span>}
              {step === 0 ? (
                <button type="button" className="btn btn-primary" onClick={next} disabled={!quote}>
                  Continue to checkout
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={submit} disabled={submitting || !quote || !customer?.profile_complete || !addr}>
                  {submitting ? "Opening secure payment…" : `Pay ${quote ? formatPaise(quote.advance_paise) : ""} advance`}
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
