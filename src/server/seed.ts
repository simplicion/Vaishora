import "server-only";
import type { Db } from "./db";
import { hashPassword } from "./crypto";
import { HYDERABAD_LOCALITY_COORDS } from "../lib/geo";
import type { PlacementCode, PlacementUnitMode } from "@/lib/pricing";

export const categories = [
  ["arabic", "Arabic", "Flowing diagonal trails with bold florals and open skin."],
  ["indian-traditional", "Indian Traditional", "Dense, symmetric patterns with lattice fills and paisleys."],
  ["bridal", "Bridal", "Full, intricate coverage for the wedding day."],
  ["mandala", "Mandala", "A centred mandala framed by crisp detailing."],
  ["minimal-modern", "Minimalistic & Modern", "Light, clean and contemporary geometric or negative-space motifs."],
  ["jewelry-floral", "Jewelry & Floral", "Hand-harness cuffs, rings, roses and leafy vines."],
] as const;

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

export const categoryPlacementRates: ReadonlyArray<
  readonly [categorySlug: string, placementCode: PlacementCode, unitMode: PlacementUnitMode, rupees: number, minutes: number, active: boolean]
> = [
  // Arabic: Palm ₹200/side, Wrist ₹350/side, Arm ₹450/side, Feet ₹250/side, Half Leg ₹400/side
  ["arabic", "front_palm", "per_side", 200, 30, true],
  ["arabic", "back_palm", "per_side", 200, 30, true],
  ["arabic", "front_wrist", "per_side", 350, 40, true],
  ["arabic", "back_wrist", "per_side", 350, 40, true],
  ["arabic", "front_arm", "per_side", 450, 50, true],
  ["arabic", "back_arm", "per_side", 450, 50, true],
  ["arabic", "feet", "per_side", 250, 35, true],
  ["arabic", "half_leg", "per_side", 400, 50, true],
  // Indian Traditional: Palm ₹250/side, Wrist ₹400/side, Arm ₹600/side, Feet ₹350/side, Half Leg ₹500/side
  ["indian-traditional", "front_palm", "per_side", 250, 40, true],
  ["indian-traditional", "back_palm", "per_side", 250, 40, true],
  ["indian-traditional", "front_wrist", "per_side", 400, 50, true],
  ["indian-traditional", "back_wrist", "per_side", 400, 50, true],
  ["indian-traditional", "front_arm", "per_side", 600, 60, true],
  ["indian-traditional", "back_arm", "per_side", 600, 60, true],
  ["indian-traditional", "feet", "per_side", 350, 45, true],
  ["indian-traditional", "half_leg", "per_side", 500, 60, true],
  // Mandala: ₹100/side
  ["mandala", "front_palm", "per_side", 100, 25, true],
  ["mandala", "back_palm", "per_side", 100, 25, true],
  ["mandala", "front_wrist", "per_side", 100, 25, true],
  ["mandala", "back_wrist", "per_side", 100, 25, true],
  ["mandala", "front_arm", "per_side", 100, 30, true],
  ["mandala", "back_arm", "per_side", 100, 30, true],
  ["mandala", "feet", "per_side", 100, 25, true],
  ["mandala", "half_leg", "per_side", 100, 35, true],
  // Minimalistic & Modern: ₹150/side
  ["minimal-modern", "front_palm", "per_side", 150, 25, true],
  ["minimal-modern", "back_palm", "per_side", 150, 25, true],
  ["minimal-modern", "front_wrist", "per_side", 150, 25, true],
  ["minimal-modern", "back_wrist", "per_side", 150, 25, true],
  ["minimal-modern", "front_arm", "per_side", 150, 30, true],
  ["minimal-modern", "back_arm", "per_side", 150, 30, true],
  ["minimal-modern", "feet", "per_side", 150, 25, true],
  ["minimal-modern", "half_leg", "per_side", 150, 35, true],
  // Jewelry & Floral: ₹100/side
  ["jewelry-floral", "front_palm", "per_side", 100, 25, true],
  ["jewelry-floral", "back_palm", "per_side", 100, 25, true],
  ["jewelry-floral", "front_wrist", "per_side", 100, 25, true],
  ["jewelry-floral", "back_wrist", "per_side", 100, 25, true],
  ["jewelry-floral", "front_arm", "per_side", 100, 30, true],
  ["jewelry-floral", "back_arm", "per_side", 100, 30, true],
  ["jewelry-floral", "feet", "per_side", 100, 25, true],
  ["jewelry-floral", "half_leg", "per_side", 100, 35, true],
  // Bridal: Full Arm ₹4,000, Both Feet ₹1,200 (combined package ₹5,200)
  ["bridal", "bridal_full_arm", "pair_package", 4000, 240, true],
  ["bridal", "bridal_full_feet", "pair_package", 1200, 90, true],
  ["bridal", "half_leg", "per_side", 800, 60, false],
];

export const categoryBundleRules: ReadonlyArray<{
  category_slug: string;
  label: string;
  required_placements: PlacementCode[];
  rupees: number;
  duration_minutes: number;
}> = [
  {
    category_slug: "bridal",
    label: "Bridal Full Arm & Both Feet Package",
    required_placements: ["bridal_full_arm", "bridal_full_feet"],
    rupees: 5200,
    duration_minutes: 330,
  },
];

export const rules = [
  // code, group, label, description, price_mult, flat ₹, dur_mult, flat_min, default, sort
  ["hands_one", "hands", "One hand", "", 1, 0, 1, 0, true, 1],
  ["hands_both", "hands", "Both hands", "", 1.8, 0, 1.8, 0, false, 2],
  ["side_front", "side", "Front (palm)", "", 1, 0, 1, 0, true, 1],
  ["side_back", "side", "Back of hand", "", 1, 0, 1, 0, false, 2],
  ["side_front_back", "side", "Front and back", "", 1.7, 0, 1.7, 0, false, 3],
  ["coverage_full", "coverage", "Full hand", "Fingertips to wrist, as shown", 1, 0, 1, 0, true, 1],
  ["coverage_half", "coverage", "Half hand", "Fingers and upper palm only", 0.65, 0, 0.65, 0, false, 2],
  ["addon_feet", "addon", "Feet mehndi (pair)", "Matching design on both feet", 1, 699, 1, 45, false, 1],
  ["addon_bridal_custom", "addon", "Bridal customisation", "Hidden initials, portraits or story elements", 1, 1499, 1, 60, false, 2],
  ["people_additional", "people", "Additional person", "Each extra person, same design and options", 0.85, 0, 0.9, 0, false, 1],
] as const;

export const localities = [
  ["Gachibowli", "West"], ["Kondapur", "West"], ["Madhapur", "West"], ["Hitech City", "West"], ["Kukatpally", "West"],
  ["Miyapur", "West"], ["Manikonda", "West"], ["Jubilee Hills", "Central"], ["Banjara Hills", "Central"], ["Ameerpet", "Central"],
  ["Begumpet", "Central"], ["Somajiguda", "Central"], ["Mehdipatnam", "Central"], ["Tolichowki", "Central"], ["Secunderabad", "North"],
  ["Kompally", "North"], ["Uppal", "East"], ["Dilsukhnagar", "East"], ["LB Nagar", "East"], ["Saroornagar", "East"], ["Meerpet", "East"],
  ["Charminar", "South"], ["Attapur", "South"],
] as const;

export interface SeedOptions {
  demo?: boolean;
  adminEmail?: string;
  adminPassword?: string;
}

export async function seedDatabase(db: Db, opts: SeedOptions = {}) {
  await db.tx(async (q) => {
    // Disable allow_demo_artists in settings - no mock or demo artists allowed
    await q.query(`INSERT INTO settings(key, value) VALUES ('allow_demo_artists', 'false'::jsonb) ON CONFLICT (key) DO UPDATE SET value = 'false'::jsonb`);
    await q.query(`INSERT INTO settings(key, value) VALUES ('platform_margin_bp', '1500'::jsonb) ON CONFLICT (key) DO NOTHING`);
    await q.query(`INSERT INTO settings(key, value) VALUES ('advance_percent', '30'::jsonb) ON CONFLICT (key) DO NOTHING`);

    for (const [i, [slug, name, desc]] of categories.entries()) {
      await q.query(
        `INSERT INTO design_categories(slug, name, description, sort, active) VALUES ($1,$2,$3,$4,true)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, sort = EXCLUDED.sort, active = true`,
        [slug, name, desc, i + 1],
      );
    }
    await q.query(
      `UPDATE design_categories SET active = false WHERE slug NOT IN ('arabic','indian-traditional','bridal','mandala','minimal-modern','jewelry-floral')`,
    );

    for (const [cat, code, unitMode, rupees, mins, active] of categoryPlacementRates) {
      await q.query(
        `INSERT INTO category_placement_rates(category_slug, placement_code, unit_mode, price_paise, duration_minutes, active)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (category_slug, placement_code) DO NOTHING`,
        [cat, code, unitMode, rupees * 100, mins, active],
      );
    }

    for (const b of categoryBundleRules) {
      const exists = await q.query(`SELECT 1 FROM category_bundle_rules WHERE category_slug = $1`, [b.category_slug]);
      if (!exists.length) {
        await q.query(
          `INSERT INTO category_bundle_rules(category_slug, label, required_placements, bundle_price_paise, duration_minutes, active)
           VALUES ($1,$2,$3::text[],$4,$5,true)`,
          [b.category_slug, b.label, b.required_placements, b.rupees * 100, b.duration_minutes],
        );
      }
    }

    for (const r of rules) {
      const [code, group, label, desc, pm, flat, dm, fm, def, sort] = r;
      await q.query(
        `INSERT INTO pricing_rules(code, group_code, label, description, price_multiplier, flat_paise, duration_multiplier, flat_minutes, is_default, sort)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (code) DO NOTHING`,
        [code, group, label, desc, pm, flat * 100, dm, fm, def, sort],
      );
    }

    // Insert localities with geographical coordinates
    for (const [name, zone] of localities) {
      const coord = HYDERABAD_LOCALITY_COORDS[name];
      await q.query(
        `INSERT INTO localities(name, zone, lat, lng, active) VALUES ($1,$2,$3,$4,true)
         ON CONFLICT (name) DO UPDATE SET zone = EXCLUDED.zone, lat = COALESCE(localities.lat, EXCLUDED.lat), lng = COALESCE(localities.lng, EXCLUDED.lng), active = true`,
        [name, zone, coord?.lat ?? null, coord?.lng ?? null],
      );
    }

    const email = (opts.adminEmail ?? process.env.ADMIN_EMAIL ?? "admin@vaishora.local").toLowerCase();
    const existing = await q.query(`SELECT 1 FROM users WHERE email = $1`, [email]);
    if (!existing.length) {
      const password = opts.adminPassword ?? process.env.ADMIN_PASSWORD ?? "admin123";
      await q.query(`INSERT INTO users(email, name, password_hash, role) VALUES ($1, 'VAISHORA Admin', $2, 'admin')`, [email, hashPassword(password)]);
      console.log(`\nAdmin user created:\n  email:    ${email}\n  password: ${password}\n`);
    }
  });
}
