// Pure pricing engine. The server is the only place that calls `computeQuote` for
// money that is charged; the client receives quotes from /api/quote. All values in paise.
import { formatPaise } from "./money";

export type RuleGroup = "hands" | "side" | "coverage" | "addon" | "people";
export type Region = "palm" | "back" | "palm_back" | "feet";

export const RETIRED_CATEGORY_REMAP: Record<string, string> = {
  minimal: "minimal-modern",
  modern: "minimal-modern",
  floral: "jewelry-floral",
  jewelry: "jewelry-floral",
  engagement: "indian-traditional",
  "full-hand": "indian-traditional",
  "back-hand": "arabic",
  feet: "indian-traditional",
};

export function resolveCategorySlug(slug: string): string {
  return RETIRED_CATEGORY_REMAP[slug] ?? slug;
}

export const PLACEMENT_CODES = [
  "front_palm",
  "back_palm",
  "front_wrist",
  "back_wrist",
  "front_arm",
  "back_arm",
  "feet",
  "half_leg",
  "bridal_full_arm",
  "bridal_full_feet",
] as const;

export type PlacementCode = (typeof PLACEMENT_CODES)[number];
export type PlacementGroup = "palm" | "wrist" | "arm" | "feet" | "half_leg" | "bridal_package";
export type PlacementUnitMode = "per_side" | "pair_package";

export interface PlacementMeta {
  code: PlacementCode;
  label: string;
  shortLabel: string;
  group: PlacementGroup;
  defaultUnitMode: PlacementUnitMode;
  maxQuantity: 1 | 2;
  sort: number;
}

export const PLACEMENT_META: Record<PlacementCode, PlacementMeta> = {
  front_palm: { code: "front_palm", label: "Front Palm", shortLabel: "Front Palm", group: "palm", defaultUnitMode: "per_side", maxQuantity: 2, sort: 1 },
  back_palm: { code: "back_palm", label: "Back Palm", shortLabel: "Back Palm", group: "palm", defaultUnitMode: "per_side", maxQuantity: 2, sort: 2 },
  front_wrist: { code: "front_wrist", label: "Front Wrist", shortLabel: "Front Wrist", group: "wrist", defaultUnitMode: "per_side", maxQuantity: 2, sort: 3 },
  back_wrist: { code: "back_wrist", label: "Back Wrist", shortLabel: "Back Wrist", group: "wrist", defaultUnitMode: "per_side", maxQuantity: 2, sort: 4 },
  front_arm: { code: "front_arm", label: "Front Arm", shortLabel: "Front Arm", group: "arm", defaultUnitMode: "per_side", maxQuantity: 2, sort: 5 },
  back_arm: { code: "back_arm", label: "Back Arm", shortLabel: "Back Arm", group: "arm", defaultUnitMode: "per_side", maxQuantity: 2, sort: 6 },
  feet: { code: "feet", label: "Feet", shortLabel: "Feet", group: "feet", defaultUnitMode: "per_side", maxQuantity: 2, sort: 7 },
  half_leg: { code: "half_leg", label: "Half Leg", shortLabel: "Half Leg", group: "half_leg", defaultUnitMode: "per_side", maxQuantity: 2, sort: 8 },
  bridal_full_arm: {
    code: "bridal_full_arm",
    label: "Full Arm (Both Hands, Front & Back)",
    shortLabel: "Full Arm",
    group: "bridal_package",
    defaultUnitMode: "pair_package",
    maxQuantity: 1,
    sort: 9,
  },
  bridal_full_feet: {
    code: "bridal_full_feet",
    label: "Both Feet (Bridal)",
    shortLabel: "Both Feet",
    group: "bridal_package",
    defaultUnitMode: "pair_package",
    maxQuantity: 1,
    sort: 10,
  },
};

export const STANDARD_PLACEMENTS: PlacementCode[] = [
  "front_palm",
  "back_palm",
  "front_wrist",
  "back_wrist",
  "front_arm",
  "back_arm",
  "feet",
  "half_leg",
];

export const BRIDAL_PLACEMENTS: PlacementCode[] = ["bridal_full_arm", "bridal_full_feet", "half_leg"];

export function isPlacementCode(value: string): value is PlacementCode {
  return (PLACEMENT_CODES as readonly string[]).includes(value);
}

export function placementLabel(code: string): string {
  return isPlacementCode(code) ? PLACEMENT_META[code].label : code;
}

export function placementShortLabel(code: string): string {
  return isPlacementCode(code) ? PLACEMENT_META[code].shortLabel : code;
}

/** Derives a DB-safe legacy region (`palm | back | palm_back | feet`) from checked placements. */
export function deriveLegacyRegion(placements: string[]): Region {
  const valid = placements.filter(isPlacementCode);
  const hasFront = valid.some((c) => c === "front_palm" || c === "front_wrist" || c === "front_arm" || c === "bridal_full_arm");
  const hasBack = valid.some((c) => c === "back_palm" || c === "back_wrist" || c === "back_arm" || c === "bridal_full_arm");
  if (hasFront && hasBack) return "palm_back";
  if (hasFront) return "palm";
  if (hasBack) return "back";
  if (valid.some((c) => c === "feet" || c === "half_leg" || c === "bridal_full_feet")) return "feet";
  return "palm";
}

/** Fallback placements when a legacy design has empty `supported_placements`. */
export function fallbackPlacementsForDesign(categorySlug: string | undefined, region: Region): PlacementCode[] {
  if (categorySlug === "bridal") return ["bridal_full_arm", "bridal_full_feet"];
  switch (region) {
    case "palm":
      return ["front_palm"];
    case "back":
      return ["back_palm"];
    case "palm_back":
      return ["front_palm", "back_palm"];
    case "feet":
      return ["feet"];
  }
}

export interface PlacementType {
  code: PlacementCode;
  label: string;
  tier_group: PlacementGroup;
  short_label: string;
  default_unit_mode: PlacementUnitMode;
  max_quantity: number;
  sort: number;
  active: boolean;
}

export interface CategoryPlacementRate {
  category_slug: string;
  placement_code: PlacementCode;
  unit_mode: PlacementUnitMode;
  price_paise: number;
  duration_minutes: number;
  active: boolean;
  label?: string;
  short_label?: string;
  tier_group?: PlacementGroup;
  max_quantity?: number;
}

export interface CategoryBundleRule {
  id: string;
  category_slug: string;
  label: string;
  required_placements: PlacementCode[];
  bundle_price_paise: number;
  duration_minutes: number | null;
  active: boolean;
}

export interface PlacementPricingContext {
  rates: CategoryPlacementRate[];
  bundles?: CategoryBundleRule[];
}

export interface PricingRule {
  code: string;
  group_code: RuleGroup;
  label: string;
  description: string;
  price_multiplier: number;
  flat_paise: number;
  duration_multiplier: number;
  flat_minutes: number;
  is_default: boolean;
  sort: number;
  active: boolean;
}

export interface PricingSettings {
  gst_enabled: boolean;
  gst_rate_bp: number; // basis points, 1800 = 18%
  advance_percent: number; // 0..100
  platform_fee_paise: number;
}

export const DEFAULT_PRICING_SETTINGS: PricingSettings = {
  gst_enabled: false,
  gst_rate_bp: 1800,
  advance_percent: 30,
  platform_fee_paise: 0,
};

export type DesignPricingMode = "platform" | "custom";

export interface QuoteDesign {
  id: string;
  name: string;
  category_slug?: string;
  region: Region;
  pricing_mode?: DesignPricingMode;
  base_price_paise: number;
  duration_minutes: number;
  supported_placements?: PlacementCode[];
}

export interface QuoteSelection {
  placement: PlacementCode;
  quantity: number; // 1 = one hand/leg side (or full pair package); 2 = both sides
}

export type PaymentMode = "advance" | "full";
export const FULL_PAYMENT_DISCOUNT_PERCENT = 5;

export interface QuoteOptions {
  hands?: string;
  side?: string;
  coverage?: string;
  addons?: string[];
  people?: number;
  selections?: QuoteSelection[];
  paymentMode?: PaymentMode;
}

export interface QuoteCoupon {
  id: string;
  code: string;
  kind: "percent" | "flat";
  value: number;
  min_order_paise: number;
  max_discount_paise: number | null;
}

export interface QuoteLine {
  kind: "design" | "option" | "addon" | "people" | "discount" | "fee" | "tax";
  code: string;
  label: string;
  quantity: number;
  amount_paise: number;
}

export interface Quote {
  lines: QuoteLine[];
  per_person_paise: number;
  subtotal_paise: number;
  discount_paise: number;
  fee_paise: number;
  tax_paise: number;
  total_paise: number;
  advance_paise: number;
  balance_paise: number;
  duration_minutes: number;
  options: Required<QuoteOptions>;
  coupon: { code: string; applied: boolean; message: string } | null;
}

export class QuoteError extends Error {}

/** Starting price (lowest active rate among the placements supported on this design). */
export function computeDesignStartingPrice(
  categorySlug: string,
  supportedPlacements: string[],
  rates: CategoryPlacementRate[],
  fallbackPaise = 10_000,
): number {
  const valid = supportedPlacements.filter(isPlacementCode);
  const activeRates = rates.filter((r) => r.active && r.category_slug === categorySlug && (valid.length === 0 || valid.includes(r.placement_code)));
  if (!activeRates.length) return fallbackPaise;
  return Math.min(...activeRates.map((r) => r.price_paise));
}

/** Default duration for one unit of the lowest/primary supported placement. */
export function defaultDurationForPlacements(
  categorySlug: string,
  supportedPlacements: string[],
  rates: CategoryPlacementRate[],
  fallbackMinutes = 30,
): number {
  const valid = supportedPlacements.filter(isPlacementCode);
  const activeRates = rates
    .filter((r) => r.active && r.category_slug === categorySlug && (valid.length === 0 || valid.includes(r.placement_code)))
    .sort((a, b) => a.price_paise - b.price_paise || a.duration_minutes - b.duration_minutes);
  return activeRates[0]?.duration_minutes ?? fallbackMinutes;
}

/** Active rate rows filtered cleanly for a specific design (`supported_placements` intersection). */
export function activeRatesForDesign(
  design: Pick<QuoteDesign, "category_slug" | "region" | "supported_placements">,
  rates: CategoryPlacementRate[],
): CategoryPlacementRate[] {
  if (!design.category_slug) return [];
  const supported = design.supported_placements?.length
    ? design.supported_placements
    : fallbackPlacementsForDesign(design.category_slug, design.region);
  const rateMap = new Map(rates.filter((r) => r.active && r.category_slug === design.category_slug).map((r) => [r.placement_code, r]));
  const ordered: CategoryPlacementRate[] = [];
  for (const code of PLACEMENT_CODES) {
    if (!supported.includes(code)) continue;
    const rate = rateMap.get(code);
    if (rate) ordered.push(rate);
  }
  return ordered;
}

/** Default selection when opening a design in booking checkout: 1 side (or package) of first supported placement. */
export function defaultSelectionsForDesign(
  design: Pick<QuoteDesign, "category_slug" | "region" | "supported_placements">,
  rates: CategoryPlacementRate[],
): QuoteSelection[] {
  const available = activeRatesForDesign(design, rates);
  if (!available.length) return [];
  return [{ placement: available[0].placement_code, quantity: 1 }];
}

/** Which side options make sense for a design's legacy artwork region. */
export function allowedSides(region: Region): string[] {
  switch (region) {
    case "palm":
      return ["side_front"];
    case "back":
      return ["side_back"];
    case "palm_back":
      return ["side_front", "side_back", "side_front_back"];
    case "feet":
      return [];
  }
}

function pick(rules: PricingRule[], group: RuleGroup, code: string | undefined, allowed?: string[]) {
  const inGroup = rules.filter((r) => r.active && r.group_code === group && (!allowed || allowed.includes(r.code)));
  if (!inGroup.length) return null;
  if (code) {
    const r = inGroup.find((x) => x.code === code);
    if (!r) throw new QuoteError(`Option "${code}" is not available for this design.`);
    return r;
  }
  return inGroup.find((r) => r.is_default) ?? inGroup.sort((a, b) => a.sort - b.sort)[0];
}

const roundRupee = (paise: number) => Math.round(paise / 100) * 100;

function computePlacementLines(
  design: QuoteDesign,
  people: number,
  rawSelections: QuoteSelection[] | undefined,
  ctx: PlacementPricingContext,
): { lines: QuoteLine[]; perPersonPaise: number; minutes: number; normalized: QuoteSelection[] } {
  const availableRates = activeRatesForDesign(design, ctx.rates);
  const byCode = new Map(availableRates.map((r) => [r.placement_code, r]));

  const requested = rawSelections?.length ? rawSelections : defaultSelectionsForDesign(design, availableRates);
  if (!requested.length) {
    throw new QuoteError("No active placement rates are configured for this design.");
  }

  // Merge duplicates cleanly and validate every selection against design + Admin matrix.
  const merged = new Map<PlacementCode, number>();
  for (const s of requested) {
    const rate = byCode.get(s.placement);
    if (!rate) {
      throw new QuoteError(`${placementLabel(s.placement)} is not offered for this design.`);
    }
    const maxQty = rate.unit_mode === "pair_package" ? 1 : (rate.max_quantity ?? PLACEMENT_META[s.placement].maxQuantity);
    const qty = Math.floor(s.quantity);
    if (!Number.isFinite(qty) || qty < 1 || qty > maxQty) {
      throw new QuoteError(
        maxQty === 1 ? `${placementLabel(s.placement)} is priced as one complete package.` : `Quantity for ${placementLabel(s.placement)} must be 1 or 2.`,
      );
    }
    merged.set(s.placement, Math.min(maxQty, (merged.get(s.placement) ?? 0) + qty));
  }

  const normalized: QuoteSelection[] = Array.from(merged.entries()).map(([placement, quantity]) => ({ placement, quantity }));
  const selectedCodes = new Set(normalized.map((x) => x.placement));

  // Match active category bundle rules (e.g. Bridal Full Arm + Both Feet = ₹5,200).
  const activeBundles = (ctx.bundles ?? [])
    .filter(
      (b) =>
        b.active &&
        b.category_slug === design.category_slug &&
        b.required_placements.length > 0 &&
        b.required_placements.every((req) => selectedCodes.has(req)),
    )
    .sort((a, b) => b.required_placements.length - a.required_placements.length);

  const lines: QuoteLine[] = [];
  const consumedByBundle = new Set<PlacementCode>();
  let perPersonPaise = 0;
  let perPersonMinutes = 0;

  for (const bundle of activeBundles) {
    if (bundle.required_placements.some((req) => consumedByBundle.has(req))) continue;
    let bundleMinutes = bundle.duration_minutes ?? 0;
    for (const req of bundle.required_placements) {
      consumedByBundle.add(req);
      if (!bundle.duration_minutes) {
        const rate = byCode.get(req)!;
        bundleMinutes += rate.duration_minutes * (merged.get(req) ?? 1);
      }
    }
    perPersonPaise += bundle.bundle_price_paise;
    perPersonMinutes += bundleMinutes;
    lines.push({
      kind: lines.length === 0 ? "design" : "option",
      code: `bundle:${bundle.id}`,
      label: bundle.label,
      quantity: 1,
      amount_paise: bundle.bundle_price_paise,
    });
  }

  for (const sel of normalized) {
    if (consumedByBundle.has(sel.placement)) continue;
    const rate = byCode.get(sel.placement)!;
    const lineAmount = rate.price_paise * sel.quantity;
    const lineMinutes = rate.duration_minutes * sel.quantity;
    perPersonPaise += lineAmount;
    perPersonMinutes += lineMinutes;
    const labelName = rate.label || placementLabel(sel.placement);
    const unitNote = rate.unit_mode === "pair_package" ? "" : sel.quantity === 1 ? " (1 side)" : ` (${sel.quantity} sides)`;
    lines.push({
      kind: lines.length === 0 ? "design" : "option",
      code: sel.placement,
      label: `${labelName}${unitNote}`,
      quantity: sel.quantity,
      amount_paise: lineAmount,
    });
  }

  perPersonPaise = roundRupee(perPersonPaise);
  perPersonMinutes = Math.max(15, Math.ceil(perPersonMinutes / 5) * 5);

  let minutes = perPersonMinutes;
  if (people > 1) {
    const extraCount = people - 1;
    lines.push({
      kind: "people",
      code: "people_additional",
      label: `Additional person × ${extraCount}`,
      quantity: extraCount,
      amount_paise: perPersonPaise * extraCount,
    });
    minutes += perPersonMinutes * extraCount;
  }

  return { lines, perPersonPaise, minutes, normalized };
}

export function computeQuote(
  design: QuoteDesign,
  rules: PricingRule[],
  settings: PricingSettings,
  opts: QuoteOptions,
  coupon?: QuoteCoupon | null,
  couponCode?: string,
  placementCtx?: PlacementPricingContext,
): Quote {
  const isCustomPricing = design.pricing_mode === "custom";
  const people = isCustomPricing ? 1 : Math.floor(opts.people ?? 1);
  if (!Number.isFinite(people) || people < 1 || people > 20) throw new QuoteError("Number of people must be between 1 and 20.");

  const hasCategoryRates = Boolean(
    !isCustomPricing &&
      placementCtx &&
      design.category_slug &&
      placementCtx.rates.some((r) => r.active && r.category_slug === design.category_slug),
  );
  const usePlacementMode =
    !isCustomPricing &&
    ((opts.selections && opts.selections.length > 0) ||
      (hasCategoryRates && !opts.hands && !opts.side && !opts.coverage && !(opts.addons?.length)));

  let lines: QuoteLine[] = [];
  let perPerson = 0;
  let minutes = 0;
  let finalHands = "";
  let finalSide = "";
  let finalCoverage = "";
  let finalAddons: string[] = [];
  let finalSelections: QuoteSelection[] = [];

  if (isCustomPricing) {
    perPerson = Math.max(100, roundRupee(design.base_price_paise));
    minutes = Math.max(15, design.duration_minutes || 60);
    lines = [
      {
        kind: "design",
        code: design.id,
        label: `${design.name} (artist custom package)`,
        quantity: 1,
        amount_paise: perPerson,
      },
    ];
  } else if (usePlacementMode) {
    if (!placementCtx || !hasCategoryRates) {
      throw new QuoteError("Placement pricing is not configured for this design.");
    }
    const res = computePlacementLines(design, people, opts.selections, placementCtx);
    lines = res.lines;
    perPerson = res.perPersonPaise;
    minutes = res.minutes;
    finalSelections = res.normalized;
  } else {
    const hands = pick(rules, "hands", opts.hands);
    const side = design.region === "feet" ? null : pick(rules, "side", opts.side, allowedSides(design.region));
    const coverage = design.region === "feet" ? null : pick(rules, "coverage", opts.coverage);
    const chosen = [hands, side, coverage].filter(Boolean) as PricingRule[];

    perPerson = design.base_price_paise;
    let perPersonMinutes = design.duration_minutes;
    for (const r of chosen) {
      perPerson = perPerson * Number(r.price_multiplier) + r.flat_paise;
      perPersonMinutes = perPersonMinutes * Number(r.duration_multiplier) + r.flat_minutes;
    }
    perPerson = roundRupee(perPerson);
    perPersonMinutes = Math.ceil(perPersonMinutes / 5) * 5;

    lines = [
      {
        kind: "design",
        code: design.id,
        label: `${design.name} — ${chosen.map((r) => r.label).join(", ") || "as shown"}`,
        quantity: 1,
        amount_paise: perPerson,
      },
    ];

    minutes = perPersonMinutes;
    const addonCodes = Array.from(new Set(opts.addons ?? []));
    const addons: string[] = [];
    for (const code of addonCodes) {
      const r = rules.find((x) => x.active && x.group_code === "addon" && x.code === code);
      if (!r) throw new QuoteError(`Add-on "${code}" is not available.`);
      if (design.region === "feet" && code === "addon_feet") continue;
      addons.push(code);
      lines.push({ kind: "addon", code, label: r.label, quantity: 1, amount_paise: r.flat_paise });
      minutes += r.flat_minutes;
    }

    if (people > 1) {
      const r = rules.find((x) => x.active && x.group_code === "people");
      const factor = r ? Number(r.price_multiplier) : 1;
      const durFactor = r ? Number(r.duration_multiplier) : 1;
      const each = roundRupee(perPerson * factor);
      lines.push({
        kind: "people",
        code: r?.code ?? "people_additional",
        label: `${r?.label ?? "Additional person"} × ${people - 1}`,
        quantity: people - 1,
        amount_paise: each * (people - 1),
      });
      minutes += Math.ceil((perPersonMinutes * durFactor * (people - 1)) / 5) * 5;
    }

    finalHands = hands?.code ?? "";
    finalSide = side?.code ?? "";
    finalCoverage = coverage?.code ?? "";
    finalAddons = addons;
  }

  const subtotal = lines.reduce((s, l) => s + l.amount_paise, 0);

  let discount = 0;
  let couponResult: Quote["coupon"] = null;
  if (couponCode) {
    if (!coupon) couponResult = { code: couponCode, applied: false, message: "This code is not valid or has expired." };
    else if (subtotal < coupon.min_order_paise)
      couponResult = { code: coupon.code, applied: false, message: `Valid on orders of ₹${coupon.min_order_paise / 100} or more.` };
    else {
      discount = coupon.kind === "percent" ? Math.round((subtotal * coupon.value) / 100) : coupon.value;
      if (coupon.max_discount_paise != null) discount = Math.min(discount, coupon.max_discount_paise);
      discount = Math.min(roundRupee(discount), subtotal);
      couponResult = { code: coupon.code, applied: true, message: "Code applied." };
      lines.push({ kind: "discount", code: coupon.code, label: `Discount (${coupon.code})`, quantity: 1, amount_paise: -discount });
    }
  }

  const paymentMode: PaymentMode = opts.paymentMode === "full" ? "full" : "advance";
  let fullOnlineDiscount = 0;
  if (paymentMode === "full") {
    const afterCoupon = Math.max(0, subtotal - discount);
    fullOnlineDiscount = Math.min(roundRupee((afterCoupon * FULL_PAYMENT_DISCOUNT_PERCENT) / 100), afterCoupon);
    if (fullOnlineDiscount > 0) {
      discount += fullOnlineDiscount;
      lines.push({
        kind: "discount",
        code: "full_online_5",
        label: `Full online payment (${FULL_PAYMENT_DISCOUNT_PERCENT}% instant discount)`,
        quantity: 1,
        amount_paise: -fullOnlineDiscount,
      });
    }
  }

  const fee = isCustomPricing ? 0 : settings.platform_fee_paise;
  if (fee > 0) lines.push({ kind: "fee", code: "platform_fee", label: "Booking fee", quantity: 1, amount_paise: fee });

  const taxable = subtotal - discount + fee;
  const tax = settings.gst_enabled ? Math.round((taxable * settings.gst_rate_bp) / 10_000) : 0;
  if (tax > 0) lines.push({ kind: "tax", code: "gst", label: `GST (${settings.gst_rate_bp / 100}%)`, quantity: 1, amount_paise: tax });

  const total = taxable + tax;
  const pct = Math.min(100, Math.max(0, settings.advance_percent));
  let advance = paymentMode === "full" ? total : Math.ceil((total * pct) / 100 / 100) * 100;
  advance = Math.min(total, Math.max(advance, total > 0 ? 100 : 0));

  return {
    lines,
    per_person_paise: perPerson,
    subtotal_paise: subtotal,
    discount_paise: discount,
    fee_paise: fee,
    tax_paise: tax,
    total_paise: total,
    advance_paise: advance,
    balance_paise: total - advance,
    duration_minutes: minutes,
    options: {
      hands: finalHands,
      side: finalSide,
      coverage: finalCoverage,
      addons: finalAddons,
      people,
      selections: finalSelections,
      paymentMode,
    },
    coupon: couponResult,
  };
}

export interface PlacementPriceQuote {
  placement: PlacementCode;
  label: string;
  pricePaise: number;
  durationMinutes: number;
}

export interface DesignPriceSummary {
  startingPaise: number;
  maxSinglePaise: number;
  startingDurationMinutes: number;
  placementQuotes: PlacementPriceQuote[];
}

/** Computes real starting and per-placement prices for a design using `computeQuote`. */
export function computeDesignPriceSummary(
  design: QuoteDesign,
  rules: PricingRule[],
  settings: PricingSettings,
  placementCtx?: PlacementPricingContext,
): DesignPriceSummary {
  if (design.pricing_mode === "custom") {
    const fixed = Math.max(100, roundRupee(design.base_price_paise));
    return {
      startingPaise: fixed,
      maxSinglePaise: fixed,
      startingDurationMinutes: Math.max(15, design.duration_minutes || 60),
      placementQuotes: [],
    };
  }
  const availableRates = placementCtx ? activeRatesForDesign(design, placementCtx.rates) : [];
  if (availableRates.length > 0) {
    const placementQuotes: PlacementPriceQuote[] = availableRates.map((rate) => {
      const q = computeQuote(
        design,
        rules,
        settings,
        { selections: [{ placement: rate.placement_code, quantity: 1 }] },
        null,
        undefined,
        placementCtx,
      );
      return {
        placement: rate.placement_code,
        label: rate.short_label || rate.label || placementShortLabel(rate.placement_code),
        pricePaise: q.total_paise,
        durationMinutes: q.duration_minutes,
      };
    });
    const sorted = [...placementQuotes].sort(
      (a, b) => a.pricePaise - b.pricePaise || a.durationMinutes - b.durationMinutes,
    );
    return {
      startingPaise: sorted[0].pricePaise,
      maxSinglePaise: sorted[sorted.length - 1].pricePaise,
      startingDurationMinutes: sorted[0].durationMinutes,
      placementQuotes,
    };
  }
  const fallback = computeQuote(design, rules, settings, {});
  return {
    startingPaise: fallback.total_paise,
    maxSinglePaise: fallback.total_paise,
    startingDurationMinutes: fallback.duration_minutes,
    placementQuotes: [],
  };
}

export interface RealPriceBracket {
  id: string;
  minPaise: number;
  maxPaise: number;
  label: string;
}

/** Builds up to 4 non-empty, non-overlapping price filter brackets from actual design prices. */
export function buildRealPriceBrackets(pricesPaise: number[]): RealPriceBracket[] {
  const unique = Array.from(new Set(pricesPaise.filter((p) => Number.isFinite(p) && p >= 0))).sort((a, b) => a - b);
  if (!unique.length) return [];

  const bucketCount = Math.min(4, unique.length);
  const brackets: RealPriceBracket[] = [];
  for (let i = 0; i < bucketCount; i++) {
    const start = Math.floor((i * unique.length) / bucketCount);
    const end = Math.floor(((i + 1) * unique.length) / bucketCount);
    const slice = unique.slice(start, end);
    if (!slice.length) continue;
    const minPaise = slice[0];
    const maxPaise = slice[slice.length - 1];
    brackets.push({
      id: minPaise === maxPaise ? `p-${minPaise}` : `${minPaise}-${maxPaise}`,
      minPaise,
      maxPaise,
      label: minPaise === maxPaise ? formatPaise(minPaise) : `${formatPaise(minPaise)} – ${formatPaise(maxPaise)}`,
    });
  }
  return brackets;
}
