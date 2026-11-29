import "server-only";
import type { Db } from "./db";
import { hashPassword } from "./crypto";
import { artworkSvg } from "../lib/mehndi/artwork";
import { HYDERABAD_LOCALITY_COORDS } from "../lib/geo";

export const categories = [
  ["arabic", "Arabic", "Flowing diagonal trails with bold florals and open skin."],
  ["indian-traditional", "Indian Traditional", "Dense, symmetric patterns with lattice fills and paisleys."],
  ["bridal", "Bridal", "Full, intricate coverage for the wedding day."],
  ["minimal", "Minimal", "Light, quick designs for everyday occasions."],
  ["mandala", "Mandala", "A centred mandala framed by finger detailing."],
  ["floral", "Floral", "Roses and leafy vines across palm and fingers."],
  ["modern", "Modern", "Geometric lines and negative space."],
  ["engagement", "Engagement", "Ring-finger focus with a refined palm motif."],
  ["full-hand", "Full Hand", "Coverage from fingertips to wrist."],
  ["back-hand", "Back Hand", "Designs made for the back of the hand."],
  ["feet", "Feet", "Mehndi for feet, for brides and festive occasions."],
] as const;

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

export const sampleArtists = [
  {
    slug: "ayesha-khan",
    name: "Ayesha Khan",
    phone: "+919849012345",
    email: "ayesha@vaishora.local",
    bio: "Senior bridal mehndi specialist in Hyderabad with 8+ years of artistry. Known for intricate Rajasthani, Arabic fusion and bespoke bridal patterns with 100% pure organic henna.",
    skill_level: "bridal_specialist" as const,
    experience_years: 8,
    specialties: ["bridal", "arabic", "indian-traditional", "mandala"],
    localities: ["Gachibowli", "Kondapur", "Madhapur", "Hitech City", "Jubilee Hills", "Banjara Hills", "Begumpet"],
  },
  {
    slug: "priya-reddy",
    name: "Priya Reddy",
    phone: "+919876543210",
    email: "priya@vaishora.local",
    bio: "Traditional and Indo-Arabic mehndi artist with 6+ years of expertise. Specialises in symmetric floral mandalas, festive party mehndi and contemporary geometric styles.",
    skill_level: "senior" as const,
    experience_years: 6,
    specialties: ["floral", "minimal", "mandala", "engagement", "indian-traditional"],
    localities: ["Kukatpally", "Miyapur", "Ameerpet", "Begumpet", "Secunderabad", "Manikonda"],
  },
  {
    slug: "fatima-begum",
    name: "Fatima Begum",
    phone: "+919123456789",
    email: "fatima@vaishora.local",
    bio: "Contemporary and organic henna practitioner with 5+ years of experience across Central and South Hyderabad. Dedicated to dark-staining herbal henna for celebratory occasions.",
    skill_level: "standard" as const,
    experience_years: 5,
    specialties: ["arabic", "minimal", "feet", "back-hand", "modern"],
    localities: ["Dilsukhnagar", "LB Nagar", "Charminar", "Mehdipatnam", "Tolichowki", "Attapur"],
  },
];

export const sampleDesigns = [
  {
    slug: "royal-bridal-heritage",
    name: "Royal Bridal Heritage",
    category_slug: "bridal",
    artist_slug: "ayesha-khan",
    description: "Full bridal arms with traditional Rajasthani jharokha, dulha-dulhan motifs, peacock trails, and shaded lotus petals.",
    region: "palm_back" as const,
    complexity: "bridal" as const,
    duration_minutes: 180,
    base_price_paise: 450000,
    featured: true,
    sort: 1,
    style: "bridal-royal" as const,
  },
  {
    slug: "blooming-arabic-trail",
    name: "Blooming Arabic Trail",
    category_slug: "arabic",
    artist_slug: "fatima-begum",
    description: "Flowing diagonal floral Arabic vines with bold shaded rose buds and delicate leafy wrist cuff.",
    region: "palm" as const,
    complexity: "moderate" as const,
    duration_minutes: 45,
    base_price_paise: 120000,
    featured: true,
    sort: 2,
    style: "arabic-trail" as const,
  },
  {
    slug: "symmetric-mandala-grace",
    name: "Symmetric Mandala Grace",
    category_slug: "mandala",
    artist_slug: "priya-reddy",
    description: "Concentric circular mandala surrounded by fine finger lattice and wrist lace detailing.",
    region: "palm" as const,
    complexity: "simple" as const,
    duration_minutes: 35,
    base_price_paise: 85000,
    featured: true,
    sort: 3,
    style: "mandala-classic" as const,
  },
  {
    slug: "minimalist-leafy-vine",
    name: "Minimalist Leafy Vine",
    category_slug: "minimal",
    artist_slug: "priya-reddy",
    description: "Contemporary single-finger vine trailing gracefully to the wrist with organic leaf accents.",
    region: "back" as const,
    complexity: "simple" as const,
    duration_minutes: 25,
    base_price_paise: 60000,
    featured: false,
    sort: 4,
    style: "minimal-dots" as const,
  },
  {
    slug: "indo-arabic-fusion-cuff",
    name: "Indo-Arabic Fusion Cuff",
    category_slug: "indian-traditional",
    artist_slug: "ayesha-khan",
    description: "Blend of Indian intricate paisleys with modern Arabic negative-space shading and geometric cuffs.",
    region: "palm" as const,
    complexity: "intricate" as const,
    duration_minutes: 60,
    base_price_paise: 180000,
    featured: true,
    sort: 5,
    style: "traditional-full" as const,
  },
  {
    slug: "lotus-bridal-feet-symphony",
    name: "Lotus Bridal Feet Symphony",
    category_slug: "feet",
    artist_slug: "fatima-begum",
    description: "Royal lotus ankle band with jaali finger wraps and traditional floral bootas on the instep.",
    region: "feet" as const,
    complexity: "intricate" as const,
    duration_minutes: 75,
    base_price_paise: 220000,
    featured: false,
    sort: 6,
    style: "feet-classic" as const,
  },
  {
    slug: "classic-celebration-floral",
    name: "Classic Celebration Floral",
    category_slug: "floral",
    artist_slug: null,
    description: "Elegant rose cluster with swirling stems, suited for festive family gatherings, sangeet and Eid across Hyderabad.",
    region: "palm" as const,
    complexity: "moderate" as const,
    duration_minutes: 40,
    base_price_paise: 95000,
    featured: true,
    sort: 7,
    style: "floral-vine" as const,
  },
  {
    slug: "modern-geometric-palms",
    name: "Modern Geometric Palms",
    category_slug: "modern",
    artist_slug: null,
    description: "Sleek diamond grids, chevron bands and clean finger linework for contemporary minimalist looks.",
    region: "back" as const,
    complexity: "simple" as const,
    duration_minutes: 30,
    base_price_paise: 75000,
    featured: false,
    sort: 8,
    style: "modern-geometric" as const,
  },
];

export async function seedDatabase(db: Db, opts: SeedOptions = {}) {
  await db.tx(async (q) => {
    // Enable allow_demo_artists in settings
    await q.query(`INSERT INTO settings(key, value) VALUES ('allow_demo_artists', 'true'::jsonb) ON CONFLICT (key) DO UPDATE SET value = 'true'::jsonb`);

    for (const [i, [slug, name, desc]] of categories.entries()) {
      await q.query(
        `INSERT INTO design_categories(slug, name, description, sort) VALUES ($1,$2,$3,$4)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, sort = EXCLUDED.sort`,
        [slug, name, desc, i],
      );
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

    // Seed Verified Hyderabad Artists
    const artistMap = new Map<string, string>();
    for (const a of sampleArtists) {
      const res = await q.query<{ id: string }>(
        `INSERT INTO artists(slug, name, phone, email, bio, skill_level, experience_years, experience_verified, status, is_demo, verified_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, true, 'active', false, now(), now())
         ON CONFLICT (slug) DO UPDATE SET
           name = EXCLUDED.name,
           phone = EXCLUDED.phone,
           bio = EXCLUDED.bio,
           skill_level = EXCLUDED.skill_level,
           experience_years = EXCLUDED.experience_years,
           experience_verified = true,
           status = 'active',
           is_demo = false,
           verified_at = COALESCE(artists.verified_at, now())
         RETURNING id`,
        [a.slug, a.name, a.phone, a.email, a.bio, a.skill_level, a.experience_years],
      );
      const artistId = res[0].id;
      artistMap.set(a.slug, artistId);

      // Artist specialties
      for (const spec of a.specialties) {
        await q.query(`INSERT INTO artist_services(artist_id, category_slug) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [artistId, spec]);
      }

      // Artist service areas
      for (const loc of a.localities) {
        await q.query(
          `INSERT INTO artist_service_areas(artist_id, locality_id)
           SELECT $1, id FROM localities WHERE name = $2
           ON CONFLICT DO NOTHING`,
          [artistId, loc],
        );
      }
    }

    // Seed Catalogue Mehndi Designs
    for (const d of sampleDesigns) {
      const artistId = d.artist_slug ? artistMap.get(d.artist_slug) ?? null : null;
      const res = await q.query<{ id: string }>(
        `INSERT INTO designs(slug, name, category_slug, artist_id, description, region, complexity, duration_minutes, base_price_paise, status, review_status, featured, sort, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active', 'approved', $10, $11, now())
         ON CONFLICT (slug) DO UPDATE SET
           name = EXCLUDED.name,
           category_slug = EXCLUDED.category_slug,
           artist_id = EXCLUDED.artist_id,
           description = EXCLUDED.description,
           region = EXCLUDED.region,
           complexity = EXCLUDED.complexity,
           duration_minutes = EXCLUDED.duration_minutes,
           base_price_paise = EXCLUDED.base_price_paise,
           status = 'active',
           review_status = 'approved',
           featured = EXCLUDED.featured,
           sort = EXCLUDED.sort
         RETURNING id`,
        [d.slug, d.name, d.category_slug, artistId, d.description, d.region, d.complexity, d.duration_minutes, d.base_price_paise, d.featured, d.sort],
      );
      const designId = res[0].id;

      // Generate vector SVG assets
      const sides: Array<"palm" | "back" | "feet"> =
        d.region === "palm_back" ? ["palm", "back"] : d.region === "feet" ? ["feet"] : [d.region as "palm" | "back"];

      for (const side of sides) {
        try {
          const svg = artworkSvg(d.style, side);
          const dataUri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
          await q.query(
            `INSERT INTO design_assets(design_id, kind, url, source) VALUES ($1, $2, $3, 'generated')
             ON CONFLICT (design_id, kind) DO UPDATE SET url = EXCLUDED.url`,
            [designId, side, dataUri],
          );
        } catch {
          // Ignore SVG baking error if any
        }
      }
    }
  });
}
