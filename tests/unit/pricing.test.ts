import { describe, expect, it } from "vitest";
import {
  buildRealPriceBrackets,
  computeDesignPriceSummary,
  computeDesignStartingPrice,
  computeQuote,
  DEFAULT_PRICING_SETTINGS,
  deriveLegacyRegion,
  PlacementPricingContext,
  PricingRule,
  PricingSettings,
  QuoteError,
  resolveCategorySlug,
} from "@/lib/pricing";
import { earningFor } from "@/server/ledger";

const rule = (code: string, group_code: PricingRule["group_code"], p: Partial<PricingRule> = {}): PricingRule => ({
  code, group_code, label: code, description: "", price_multiplier: 1, flat_paise: 0, duration_multiplier: 1, flat_minutes: 0, is_default: false, sort: 0, active: true, ...p,
});

const rules: PricingRule[] = [
  rule("hands_one", "hands", { is_default: true }),
  rule("hands_both", "hands", { price_multiplier: 1.8, duration_multiplier: 1.8 }),
  rule("side_front", "side", { is_default: true }),
  rule("side_back", "side"),
  rule("side_front_back", "side", { price_multiplier: 1.7, duration_multiplier: 1.7 }),
  rule("coverage_full", "coverage", { is_default: true }),
  rule("coverage_half", "coverage", { price_multiplier: 0.65, duration_multiplier: 0.65 }),
  rule("addon_feet", "addon", { flat_paise: 69900, flat_minutes: 45 }),
  rule("addon_bridal_custom", "addon", { flat_paise: 149900, flat_minutes: 60 }),
  rule("people_additional", "people", { price_multiplier: 0.85, duration_multiplier: 0.9 }),
];
const settings: PricingSettings = { gst_enabled: false, gst_rate_bp: 1800, advance_percent: 30, platform_fee_paise: 0 };
const mandala = { id: "d1", name: "Classic Mandala", region: "palm" as const, base_price_paise: 99900, duration_minutes: 60 };
const both = { ...mandala, region: "palm_back" as const };

const placementCtx: PlacementPricingContext = {
  rates: [
    { category_slug: "arabic", placement_code: "front_palm", unit_mode: "per_side", price_paise: 20000, duration_minutes: 30, active: true },
    { category_slug: "arabic", placement_code: "back_palm", unit_mode: "per_side", price_paise: 20000, duration_minutes: 30, active: true },
    { category_slug: "arabic", placement_code: "front_wrist", unit_mode: "per_side", price_paise: 35000, duration_minutes: 40, active: true },
    { category_slug: "arabic", placement_code: "front_arm", unit_mode: "per_side", price_paise: 45000, duration_minutes: 50, active: true },
    { category_slug: "indian-traditional", placement_code: "front_palm", unit_mode: "per_side", price_paise: 25000, duration_minutes: 40, active: true },
    { category_slug: "indian-traditional", placement_code: "front_wrist", unit_mode: "per_side", price_paise: 40000, duration_minutes: 50, active: true },
    { category_slug: "indian-traditional", placement_code: "front_arm", unit_mode: "per_side", price_paise: 60000, duration_minutes: 60, active: true },
    { category_slug: "minimal-modern", placement_code: "front_palm", unit_mode: "per_side", price_paise: 15000, duration_minutes: 25, active: true },
    { category_slug: "jewelry-floral", placement_code: "back_palm", unit_mode: "per_side", price_paise: 10000, duration_minutes: 25, active: true },
    { category_slug: "bridal", placement_code: "bridal_full_arm", unit_mode: "pair_package", price_paise: 400000, duration_minutes: 240, active: true },
    { category_slug: "bridal", placement_code: "bridal_full_feet", unit_mode: "pair_package", price_paise: 120000, duration_minutes: 90, active: true },
  ],
  bundles: [
    {
      id: "b-bridal",
      category_slug: "bridal",
      label: "Bridal Full Arm & Both Feet Package",
      required_placements: ["bridal_full_arm", "bridal_full_feet"],
      bundle_price_paise: 520000,
      duration_minutes: 330,
      active: true,
    },
  ],
};

describe("computeQuote", () => {
  it("defaults to one hand, front, full — the starting price", () => {
    const q = computeQuote(mandala, rules, settings, {});
    expect(q.total_paise).toBe(99900);
    expect(q.duration_minutes).toBe(60);
    expect(q.advance_paise).toBe(30000); // 30% rounded up to the rupee
    expect(q.balance_paise).toBe(69900);
  });

  it("applies multipliers, add-ons and extra people (matches the E2E-verified ₹4,025)", () => {
    const q = computeQuote(mandala, rules, settings, { hands: "hands_both", addons: ["addon_feet"], people: 2 });
    expect(q.per_person_paise).toBe(179800);
    expect(q.lines.find((l) => l.kind === "people")!.amount_paise).toBe(152800);
    expect(q.total_paise).toBe(179800 + 69900 + 152800);
    expect(q.duration_minutes).toBe(110 + 45 + 100);
  });

  it("rejects a side option the design artwork does not support", () => {
    expect(() => computeQuote(mandala, rules, settings, { side: "side_back" })).toThrow(QuoteError);
    expect(computeQuote(both, rules, settings, { side: "side_front_back" }).total_paise).toBe(169800);
  });

  it("rejects unknown add-ons and invalid people counts", () => {
    expect(() => computeQuote(mandala, rules, settings, { addons: ["free_money"] })).toThrow(QuoteError);
    expect(() => computeQuote(mandala, rules, settings, { people: 0 })).toThrow(QuoteError);
    expect(() => computeQuote(mandala, rules, settings, { people: 21 })).toThrow(QuoteError);
  });

  it("ignores inactive rules", () => {
    const off = rules.map((r) => (r.code === "hands_both" ? { ...r, active: false } : r));
    expect(() => computeQuote(mandala, off, settings, { hands: "hands_both" })).toThrow(QuoteError);
  });

  it("applies percent coupons with a cap, and reports minimum-order failures", () => {
    const coupon = { id: "c", code: "WED10", kind: "percent" as const, value: 10, min_order_paise: 50000, max_discount_paise: 5000 };
    const q = computeQuote(mandala, rules, settings, { hands: "hands_both" }, coupon, "WED10");
    expect(q.discount_paise).toBe(5000);
    expect(q.coupon?.applied).toBe(true);
    const small = computeQuote({ ...mandala, base_price_paise: 30000 }, rules, settings, {}, coupon, "WED10");
    expect(small.coupon?.applied).toBe(false);
    expect(small.discount_paise).toBe(0);
    const unknown = computeQuote(mandala, rules, settings, {}, null, "NOPE");
    expect(unknown.coupon?.applied).toBe(false);
  });

  it("adds GST and fees only when configured", () => {
    const q = computeQuote(mandala, rules, { ...settings, gst_enabled: true, platform_fee_paise: 4900 }, {});
    expect(q.fee_paise).toBe(4900);
    expect(q.tax_paise).toBe(Math.round((99900 + 4900) * 0.18));
    expect(q.total_paise).toBe(99900 + 4900 + q.tax_paise);
  });

  it("feet designs ignore side/coverage and the feet add-on", () => {
    const feet = { ...mandala, region: "feet" as const };
    const q = computeQuote(feet, rules, settings, { addons: ["addon_feet"] });
    expect(q.total_paise).toBe(99900);
    expect(q.options.side).toBe("");
  });
});

describe("placement-based pricing & 30/15/15/70 split", () => {
  const arabic = {
    id: "d-arabic",
    name: "Arabic Vine",
    category_slug: "arabic",
    region: "palm_back" as const,
    base_price_paise: 20000,
    duration_minutes: 30,
    supported_placements: ["front_palm", "back_palm", "front_wrist", "front_arm"] as const,
  };

  it("prices Arabic palm at ₹200/side, ₹400 for 1 hand both sides, ₹800 for 2 hands 4 sides", () => {
    const oneSide = computeQuote(
      { ...arabic, supported_placements: [...arabic.supported_placements] },
      rules,
      settings,
      { selections: [{ placement: "front_palm", quantity: 1 }] },
      null,
      undefined,
      placementCtx,
    );
    expect(oneSide.total_paise).toBe(20000);

    const oneHandBoth = computeQuote(
      { ...arabic, supported_placements: [...arabic.supported_placements] },
      rules,
      settings,
      { selections: [{ placement: "front_palm", quantity: 1 }, { placement: "back_palm", quantity: 1 }] },
      null,
      undefined,
      placementCtx,
    );
    expect(oneHandBoth.total_paise).toBe(40000);

    const twoHandsBoth = computeQuote(
      { ...arabic, supported_placements: [...arabic.supported_placements] },
      rules,
      settings,
      { selections: [{ placement: "front_palm", quantity: 2 }, { placement: "back_palm", quantity: 2 }] },
      null,
      undefined,
      placementCtx,
    );
    expect(twoHandsBoth.total_paise).toBe(80000);
    expect(twoHandsBoth.advance_paise).toBe(24000); // 30%
  });

  it("prices Arabic wrist/arm, Indian, Minimal & Modern (₹150), Jewelry & Floral (₹100)", () => {
    const arabicWristArm = computeQuote(
      { ...arabic, supported_placements: [...arabic.supported_placements] },
      rules,
      settings,
      { selections: [{ placement: "front_wrist", quantity: 1 }, { placement: "front_arm", quantity: 1 }] },
      null,
      undefined,
      placementCtx,
    );
    expect(arabicWristArm.total_paise).toBe(80000); // 350 + 450

    const indianAll = computeQuote(
      {
        id: "d-ind",
        name: "Royal Indian",
        category_slug: "indian-traditional",
        region: "palm" as const,
        base_price_paise: 25000,
        duration_minutes: 40,
        supported_placements: ["front_palm", "front_wrist", "front_arm"],
      },
      rules,
      settings,
      { selections: [{ placement: "front_palm", quantity: 1 }, { placement: "front_wrist", quantity: 1 }, { placement: "front_arm", quantity: 1 }] },
      null,
      undefined,
      placementCtx,
    );
    expect(indianAll.total_paise).toBe(125000); // 250 + 400 + 600

    expect(computeDesignStartingPrice("minimal-modern", ["front_palm"], placementCtx.rates)).toBe(15000);
    expect(computeDesignStartingPrice("jewelry-floral", ["back_palm"], placementCtx.rates)).toBe(10000);
  });

  it("prices Bridal Full Arm ₹4,000, Both Feet ₹1,200, and combined bundle ₹5,200", () => {
    const bridal = {
      id: "d-bridal",
      name: "Bridal Royal",
      category_slug: "bridal",
      region: "palm_back" as const,
      base_price_paise: 120000,
      duration_minutes: 90,
      supported_placements: ["bridal_full_arm", "bridal_full_feet"] as ("bridal_full_arm" | "bridal_full_feet")[],
    };
    const armOnly = computeQuote(bridal, rules, settings, { selections: [{ placement: "bridal_full_arm", quantity: 1 }] }, null, undefined, placementCtx);
    expect(armOnly.total_paise).toBe(400000);

    const bothBundle = computeQuote(
      bridal,
      rules,
      settings,
      { selections: [{ placement: "bridal_full_arm", quantity: 1 }, { placement: "bridal_full_feet", quantity: 1 }] },
      null,
      undefined,
      placementCtx,
    );
    expect(bothBundle.total_paise).toBe(520000);
    expect(bothBundle.duration_minutes).toBe(330);
  });

  it("rejects placements not supported on the design", () => {
    expect(() =>
      computeQuote(
        { id: "d-sub", name: "Palm Only", category_slug: "arabic", region: "palm", base_price_paise: 20000, duration_minutes: 30, supported_placements: ["front_palm"] },
        rules,
        settings,
        { selections: [{ placement: "feet", quantity: 1 }] },
        null,
        undefined,
        placementCtx,
      ),
    ).toThrow(QuoteError);
  });

  it("splits 30% online advance into 15% platform commission + 15% artist wallet, with 70% offline", () => {
    const q = computeQuote(
      { id: "d-a", name: "Arabic Palm", category_slug: "arabic", region: "palm", base_price_paise: 20000, duration_minutes: 30, supported_placements: ["front_palm"] },
      rules,
      settings,
      { selections: [{ placement: "front_palm", quantity: 2 }] },
      null,
      undefined,
      placementCtx,
    );
    // Suppose ₹1,000 test total (using 2 front palms + 1 wrist? Let's test 1,00000 paise via ₹5,200 bridal or direct earningFor)
    expect(q.total_paise).toBe(40000);
    expect(q.advance_paise).toBe(12000); // 30% of ₹400 = ₹120
    expect(q.balance_paise).toBe(28000); // 70% offline = ₹280

    const ledger = earningFor(100000, 30000, 1500);
    expect(ledger.gross_paise).toBe(100000);
    expect(ledger.advance_paise).toBe(30000); // 30% paid online
    expect(ledger.cash_paise).toBe(70000); // 70% offline
    expect(ledger.margin_paise).toBe(15000); // 15% platform commission
    expect(ledger.payable_paise).toBe(15000); // remaining 15% to artist wallet for payout
    expect(ledger.net_paise).toBe(85000); // 85% total artist earnings
  });

  it("derives legacy region cleanly from checked placements", () => {
    expect(deriveLegacyRegion(["front_palm"])).toBe("palm");
    expect(deriveLegacyRegion(["back_palm"])).toBe("back");
    expect(deriveLegacyRegion(["front_palm", "back_palm"])).toBe("palm_back");
    expect(deriveLegacyRegion(["feet", "half_leg"])).toBe("feet");
  });
});

describe("real filter pricing summary & brackets", () => {
  it("computes real starting and per-placement prices via computeQuote including fees and GST", () => {
    const bridal = {
      id: "d-bridal",
      name: "Bridal Royal",
      category_slug: "bridal",
      region: "palm_back" as const,
      base_price_paise: 120000,
      duration_minutes: 90,
      supported_placements: ["bridal_full_arm", "bridal_full_feet"] as ("bridal_full_arm" | "bridal_full_feet")[],
    };
    const baseSummary = computeDesignPriceSummary(bridal, rules, DEFAULT_PRICING_SETTINGS, placementCtx);
    expect(baseSummary.startingPaise).toBe(120000);
    expect(baseSummary.maxSinglePaise).toBe(400000);
    expect(baseSummary.placementQuotes).toHaveLength(2);

    const withFeeAndGst = computeDesignPriceSummary(
      bridal,
      rules,
      { ...DEFAULT_PRICING_SETTINGS, platform_fee_paise: 5000, gst_enabled: true, gst_rate_bp: 1800 },
      placementCtx,
    );
    expect(withFeeAndGst.startingPaise).toBe(120000 + 5000 + Math.round((120000 + 5000) * 0.18));

    const legacySummary = computeDesignPriceSummary(mandala, rules, DEFAULT_PRICING_SETTINGS);
    expect(legacySummary.startingPaise).toBe(99900);
    expect(legacySummary.placementQuotes).toEqual([]);
  });

  it("builds non-empty dynamic price brackets strictly from real design prices", () => {
    expect(buildRealPriceBrackets([])).toEqual([]);

    expect(buildRealPriceBrackets([20000, 20000])).toEqual([
      { id: "p-20000", minPaise: 20000, maxPaise: 20000, label: "₹200" },
    ]);

    expect(buildRealPriceBrackets([10000, 20000, 120000])).toEqual([
      { id: "p-10000", minPaise: 10000, maxPaise: 10000, label: "₹100" },
      { id: "p-20000", minPaise: 20000, maxPaise: 20000, label: "₹200" },
      { id: "p-120000", minPaise: 120000, maxPaise: 120000, label: "₹1,200" },
    ]);

    const many = [10000, 15000, 20000, 25000, 35000, 45000, 120000, 400000];
    const brackets = buildRealPriceBrackets(many);
    expect(brackets).toHaveLength(4);
    for (let i = 1; i < brackets.length; i++) {
      expect(brackets[i].minPaise).toBeGreaterThan(brackets[i - 1].maxPaise);
    }
    for (const price of many) {
      expect(brackets.filter((b) => price >= b.minPaise && price <= b.maxPaise)).toHaveLength(1);
    }
  });

  it("resolves retired category slugs to active categories", () => {
    expect(resolveCategorySlug("engagement")).toBe("indian-traditional");
    expect(resolveCategorySlug("floral")).toBe("jewelry-floral");
    expect(resolveCategorySlug("minimal")).toBe("minimal-modern");
    expect(resolveCategorySlug("arabic")).toBe("arabic");
  });

  it("uses artist custom fixed price without platform calculations or platform fee", () => {
    const customDesign = {
      id: "d-custom",
      name: "Bridal Custom Package",
      category_slug: "arabic",
      region: "palm_back" as const,
      pricing_mode: "custom" as const,
      base_price_paise: 150000,
      duration_minutes: 60,
      supported_placements: ["front_palm", "back_palm"] as ("front_palm" | "back_palm")[],
    };
    const settingsWithFee = { ...settings, platform_fee_paise: 5000 };

    // Even if client passes people: 4 or selections, custom mode uses exact fixed price and fee = 0
    const qAdvance = computeQuote(
      customDesign,
      rules,
      settingsWithFee,
      { people: 4, selections: [{ placement: "front_palm", quantity: 2 }], paymentMode: "advance" },
      null,
      undefined,
      placementCtx,
    );
    expect(qAdvance.subtotal_paise).toBe(150000);
    expect(qAdvance.fee_paise).toBe(0);
    expect(qAdvance.total_paise).toBe(150000);
    expect(qAdvance.advance_paise).toBe(45000);
    expect(qAdvance.balance_paise).toBe(105000);

    const qFull = computeQuote(customDesign, rules, settingsWithFee, { paymentMode: "full" }, null, undefined, placementCtx);
    expect(qFull.discount_paise).toBe(7500);
    expect(qFull.total_paise).toBe(142500);
    expect(qFull.advance_paise).toBe(142500);
    expect(qFull.balance_paise).toBe(0);

    const summary = computeDesignPriceSummary(customDesign, rules, settingsWithFee, placementCtx);
    expect(summary.startingPaise).toBe(150000);
    expect(summary.maxSinglePaise).toBe(150000);
    expect(summary.placementQuotes).toEqual([]);
  });
});
