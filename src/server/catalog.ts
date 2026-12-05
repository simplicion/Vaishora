import "server-only";
import { getDb, Queryable } from "./db";
import type { CategoryBundleRule, CategoryPlacementRate, DesignPricingMode, PlacementCode, PlacementType, PricingRule, Region } from "@/lib/pricing";

export interface DesignCategory {
  slug: string;
  name: string;
  description: string;
  sort: number;
  active: boolean;
}

export interface Design {
  id: string;
  slug: string;
  name: string;
  category_slug: string;
  category_name: string;
  description: string;
  region: Region;
  complexity: "simple" | "moderate" | "intricate" | "bridal";
  duration_minutes: number;
  pricing_mode: DesignPricingMode;
  base_price_paise: number;
  supported_placements: PlacementCode[];
  artist_eligibility: "standard" | "senior" | "bridal_specialist";
  status: "active" | "draft" | "unavailable";
  featured: boolean;
  sort: number;
  assets: { palm?: string; back?: string; feet?: string; palm_photo?: string; back_photo?: string; model_front?: string; model_back?: string };
  /** Owner when this is an artist's own design (booked with that artist); null for platform designs. */
  artist_id: string | null;
  artist_name: string | null;
  artist_slug: string | null;
  artist_is_published?: boolean;
  review_status: "pending" | "approved" | "rejected";
  includes: string;
  video_url: string | null;
  /** Real photos of the artist's work (first = cover). */
  photos: string[];
  /** Service areas the designing artist serves (empty for platform designs = all areas). */
  localities: string[];
  service_locations: Array<{ name: string; lat: number; lng: number; zone?: string }>;
}

const DESIGN_SELECT = `
  SELECT d.id, d.slug, d.name, d.category_slug, c.name AS category_name, d.description, d.region,
         d.complexity,
         COALESCE(
           (SELECT MIN(r.duration_minutes)::int
            FROM category_placement_rates r
            WHERE r.category_slug = d.category_slug
              AND r.active
              AND (cardinality(d.supported_placements) = 0 OR r.placement_code = ANY(d.supported_placements))),
           d.duration_minutes
         ) AS duration_minutes,
         d.pricing_mode,
         CASE
           WHEN d.pricing_mode = 'custom' THEN d.base_price_paise
           ELSE COALESCE(
             (SELECT MIN(r.price_paise)::int
              FROM category_placement_rates r
              WHERE r.category_slug = d.category_slug
                AND r.active
                AND (cardinality(d.supported_placements) = 0 OR r.placement_code = ANY(d.supported_placements))),
             d.base_price_paise
           )
         END AS base_price_paise,
         COALESCE(d.supported_placements, '{}') AS supported_placements,
         d.artist_eligibility, d.status,
         d.featured, d.sort,
         COALESCE((SELECT jsonb_object_agg(a.kind, a.url) FROM design_assets a WHERE a.design_id = d.id), '{}'::jsonb) AS assets,
         d.artist_id, ar.name AS artist_name, ar.slug AS artist_slug, COALESCE(ar.is_published, true) AS artist_is_published, d.review_status, d.includes, d.video_url,
         COALESCE((SELECT array_agg(p.url ORDER BY p.sort, p.created_at) FROM design_photos p WHERE p.design_id = d.id), '{}') AS photos,
         COALESCE((SELECT array_agg(l.name ORDER BY l.name) FROM artist_service_areas sa JOIN localities l ON l.id = sa.locality_id WHERE sa.artist_id = d.artist_id AND l.active), '{}') AS localities,
         COALESCE((SELECT jsonb_agg(jsonb_build_object('name', l.name, 'lat', l.lat, 'lng', l.lng, 'zone', l.zone)) FROM artist_service_areas sa JOIN localities l ON l.id = sa.locality_id WHERE sa.artist_id = d.artist_id AND l.active AND l.lat IS NOT NULL), '[]'::jsonb) AS service_locations
  FROM designs d JOIN design_categories c ON c.slug = d.category_slug LEFT JOIN artists ar ON ar.id = d.artist_id`;

/** Publicly listed: not draft, approved, category active, and (if an artist's) the artist is active. */
const PUBLIC_WHERE = `d.status <> 'draft' AND c.active AND d.review_status = 'approved' AND (d.artist_id IS NULL OR (ar.status = 'active' AND d.status = 'active'))`;

export async function listDesigns(opts: { includeInactive?: boolean } = {}, q?: Queryable): Promise<Design[]> {
  const db = q ?? (await getDb());
  const where = opts.includeInactive ? "" : `WHERE ${PUBLIC_WHERE}`;
  return db.query<Design>(`${DESIGN_SELECT} ${where} ORDER BY d.featured DESC, d.sort, d.name`);
}

export async function getDesignBySlug(slug: string, q?: Queryable): Promise<Design | null> {
  // Note: returns unpublished designs too; booking code checks status/review/owner (see bookings.ts).
  const db = q ?? (await getDb());
  const rows = await db.query<Design>(`${DESIGN_SELECT} WHERE d.slug = $1`, [slug]);
  return rows[0] ?? null;
}

export async function getDesignById(id: string, q?: Queryable): Promise<Design | null> {
  const db = q ?? (await getDb());
  const rows = await db.query<Design>(`${DESIGN_SELECT} WHERE d.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function listCategories(opts: { includeInactive?: boolean } = {}, q?: Queryable): Promise<DesignCategory[]> {
  const db = q ?? (await getDb());
  return db.query<DesignCategory>(
    `SELECT slug, name, description, sort, active FROM design_categories ${opts.includeInactive ? "" : "WHERE active"} ORDER BY sort, name`,
  );
}

export async function listPricingRules(opts: { includeInactive?: boolean } = {}, q?: Queryable): Promise<PricingRule[]> {
  const db = q ?? (await getDb());
  const rows = await db.query<PricingRule>(
    `SELECT code, group_code, label, description, price_multiplier::float8 AS price_multiplier, flat_paise,
            duration_multiplier::float8 AS duration_multiplier, flat_minutes, is_default, sort, active
     FROM pricing_rules ${opts.includeInactive ? "" : "WHERE active"} ORDER BY group_code, sort`,
  );
  return rows;
}

export async function listPlacementTypes(opts: { includeInactive?: boolean } = {}, q?: Queryable): Promise<PlacementType[]> {
  const db = q ?? (await getDb());
  return db.query<PlacementType>(
    `SELECT code, label, tier_group, short_label, default_unit_mode, max_quantity, sort, active
     FROM placement_types ${opts.includeInactive ? "" : "WHERE active"} ORDER BY sort`,
  );
}

export async function listCategoryPlacementRates(
  opts: { categorySlug?: string; includeInactive?: boolean } = {},
  q?: Queryable,
): Promise<CategoryPlacementRate[]> {
  const db = q ?? (await getDb());
  const where: string[] = [];
  const params: unknown[] = [];
  if (!opts.includeInactive) where.push("r.active AND p.active");
  if (opts.categorySlug) {
    params.push(opts.categorySlug);
    where.push(`r.category_slug = $${params.length}`);
  }
  const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";
  return db.query<CategoryPlacementRate>(
    `SELECT r.category_slug, r.placement_code, r.unit_mode, r.price_paise, r.duration_minutes, r.active,
            p.label, p.short_label, p.tier_group, p.max_quantity
     FROM category_placement_rates r
     JOIN placement_types p ON p.code = r.placement_code
     ${sqlWhere}
     ORDER BY r.category_slug, p.sort`,
    params,
  );
}

export async function listCategoryBundleRules(
  opts: { categorySlug?: string; includeInactive?: boolean } = {},
  q?: Queryable,
): Promise<CategoryBundleRule[]> {
  const db = q ?? (await getDb());
  const where: string[] = [];
  const params: unknown[] = [];
  if (!opts.includeInactive) where.push("active");
  if (opts.categorySlug) {
    params.push(opts.categorySlug);
    where.push(`category_slug = $${params.length}`);
  }
  const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";
  return db.query<CategoryBundleRule>(
    `SELECT id, category_slug, label, required_placements, bundle_price_paise, duration_minutes, active
     FROM category_bundle_rules ${sqlWhere} ORDER BY created_at`,
    params,
  );
}

export interface Locality {
  id: number;
  name: string;
  zone: string;
  city: string;
  lat: number | null;
  lng: number | null;
  active: boolean;
}

export async function listLocalities(opts: { includeInactive?: boolean } = {}, q?: Queryable): Promise<Locality[]> {
  const db = q ?? (await getDb());
  return db.query<Locality>(`SELECT id, name, zone, city, lat, lng, active FROM localities ${opts.includeInactive ? "" : "WHERE active"} ORDER BY name`);
}

export interface PublicArtist {
  id: string;
  slug: string;
  name: string;
  bio: string;
  photo_url: string | null;
  instagram: string | null;
  facebook: string | null;
  youtube: string | null;
  experience_years: number | null;
  experience_verified: boolean;
  skill_level: string;
  verified: boolean;
  is_published: boolean;
  is_demo: boolean;
  specialties: string[];
  localities: string[];
  portfolio: { image_url: string; caption: string }[];
  rating: number | null;
  review_count: number;
}

export async function listPublicArtists(opts: { includeDemo: boolean; slug?: string }, q?: Queryable): Promise<PublicArtist[]> {
  const db = q ?? (await getDb());
  const params: unknown[] = [opts.includeDemo];
  let extra = "";
  if (opts.slug) {
    params.push(opts.slug);
    extra = ` AND a.slug = $2`;
  }
  return db.query<PublicArtist>(
    `SELECT a.id, a.slug, a.name, a.bio, a.photo_url, a.instagram, a.facebook, a.youtube,
            CASE WHEN a.experience_verified THEN a.experience_years END AS experience_years,
            a.experience_verified, a.skill_level, (a.verified_at IS NOT NULL) AS verified, a.is_published, a.is_demo,
            COALESCE((SELECT array_agg(c.name ORDER BY c.sort) FROM artist_services s JOIN design_categories c ON c.slug = s.category_slug WHERE s.artist_id = a.id AND c.active), '{}') AS specialties,
            COALESCE((SELECT array_agg(l.name ORDER BY l.name) FROM artist_service_areas sa JOIN localities l ON l.id = sa.locality_id WHERE sa.artist_id = a.id AND l.active), '{}') AS localities,
            COALESCE((SELECT jsonb_agg(jsonb_build_object('image_url', p.image_url, 'caption', p.caption) ORDER BY p.sort) FROM artist_portfolios p WHERE p.artist_id = a.id), '[]'::jsonb) AS portfolio,
            (SELECT round(avg(r.rating)::numeric, 1)::float8 FROM reviews r WHERE r.artist_id = a.id AND r.status = 'published') AS rating,
            (SELECT count(*)::int FROM reviews r WHERE r.artist_id = a.id AND r.status = 'published') AS review_count
     FROM artists a
     WHERE a.status = 'active' AND (NOT a.is_demo OR $1)${extra}
     ORDER BY a.is_demo, a.is_published DESC, (a.verified_at IS NOT NULL) DESC,
              ((SELECT count(*) FROM reviews r WHERE r.artist_id = a.id AND r.status = 'published') > 0) DESC,
              (SELECT avg(r.rating) FROM reviews r WHERE r.artist_id = a.id AND r.status = 'published') DESC NULLS LAST,
              (SELECT count(*) FROM reviews r WHERE r.artist_id = a.id AND r.status = 'published') DESC,
              a.name`,
    params,
  );
}
