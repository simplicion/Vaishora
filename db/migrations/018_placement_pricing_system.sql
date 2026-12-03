-- Placement-based pricing matrix, 6 curated categories/specialties, and 15% platform rate default.

CREATE TABLE IF NOT EXISTS placement_types (
  code text PRIMARY KEY,
  label text NOT NULL,
  tier_group text NOT NULL CHECK (tier_group IN ('palm', 'wrist', 'arm', 'feet', 'half_leg', 'bridal_package')),
  short_label text NOT NULL DEFAULT '',
  default_unit_mode text NOT NULL DEFAULT 'per_side' CHECK (default_unit_mode IN ('per_side', 'pair_package')),
  max_quantity int NOT NULL DEFAULT 2 CHECK (max_quantity BETWEEN 1 AND 2),
  sort int NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS category_placement_rates (
  category_slug text NOT NULL REFERENCES design_categories(slug) ON UPDATE CASCADE ON DELETE CASCADE,
  placement_code text NOT NULL REFERENCES placement_types(code) ON UPDATE CASCADE ON DELETE CASCADE,
  unit_mode text NOT NULL DEFAULT 'per_side' CHECK (unit_mode IN ('per_side', 'pair_package')),
  price_paise int NOT NULL CHECK (price_paise >= 0),
  duration_minutes int NOT NULL DEFAULT 30 CHECK (duration_minutes >= 5),
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (category_slug, placement_code)
);

CREATE TABLE IF NOT EXISTS category_bundle_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_slug text NOT NULL REFERENCES design_categories(slug) ON UPDATE CASCADE ON DELETE CASCADE,
  label text NOT NULL,
  required_placements text[] NOT NULL,
  bundle_price_paise int NOT NULL CHECK (bundle_price_paise >= 0),
  duration_minutes int CHECK (duration_minutes IS NULL OR duration_minutes >= 5),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS category_bundle_rules_cat_idx ON category_bundle_rules(category_slug);

ALTER TABLE designs
  ADD COLUMN IF NOT EXISTS supported_placements text[] NOT NULL DEFAULT '{}';

INSERT INTO placement_types(code, label, tier_group, short_label, default_unit_mode, max_quantity, sort, active)
VALUES
  ('front_palm', 'Front Palm', 'palm', 'Front Palm', 'per_side', 2, 1, true),
  ('back_palm', 'Back Palm', 'palm', 'Back Palm', 'per_side', 2, 2, true),
  ('front_wrist', 'Front Wrist', 'wrist', 'Front Wrist', 'per_side', 2, 3, true),
  ('back_wrist', 'Back Wrist', 'wrist', 'Back Wrist', 'per_side', 2, 4, true),
  ('front_arm', 'Front Arm', 'arm', 'Front Arm', 'per_side', 2, 5, true),
  ('back_arm', 'Back Arm', 'arm', 'Back Arm', 'per_side', 2, 6, true),
  ('feet', 'Feet', 'feet', 'Feet', 'per_side', 2, 7, true),
  ('half_leg', 'Half Leg', 'half_leg', 'Half Leg', 'per_side', 2, 8, true),
  ('bridal_full_arm', 'Full Arm (Both Hands, Front & Back)', 'bridal_package', 'Full Arm', 'pair_package', 1, 9, true),
  ('bridal_full_feet', 'Both Feet (Bridal)', 'bridal_package', 'Both Feet', 'pair_package', 1, 10, true)
ON CONFLICT (code) DO UPDATE SET
  label = EXCLUDED.label,
  tier_group = EXCLUDED.tier_group,
  short_label = EXCLUDED.short_label,
  default_unit_mode = EXCLUDED.default_unit_mode,
  max_quantity = EXCLUDED.max_quantity,
  sort = EXCLUDED.sort,
  active = EXCLUDED.active;

-- Migrate already-populated databases (leave empty test databases untouched so test fixtures control their own categories).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM design_categories) THEN
    INSERT INTO design_categories(slug, name, description, sort, active)
    VALUES
      ('arabic', 'Arabic', 'Flowing diagonal trails with bold florals and open skin.', 1, true),
      ('indian-traditional', 'Indian Traditional', 'Dense, symmetric patterns with lattice fills and paisleys.', 2, true),
      ('bridal', 'Bridal', 'Full, intricate coverage for the wedding day.', 3, true),
      ('mandala', 'Mandala', 'A centred mandala framed by crisp detailing.', 4, true),
      ('minimal-modern', 'Minimalistic & Modern', 'Light, clean and contemporary geometric or negative-space motifs.', 5, true),
      ('jewelry-floral', 'Jewelry & Floral', 'Hand-harness cuffs, rings, roses and leafy vines.', 6, true)
    ON CONFLICT (slug) DO UPDATE SET
      name = EXCLUDED.name,
      description = EXCLUDED.description,
      sort = EXCLUDED.sort,
      active = true;

    UPDATE designs
    SET category_slug = CASE category_slug
      WHEN 'minimal' THEN 'minimal-modern'
      WHEN 'modern' THEN 'minimal-modern'
      WHEN 'floral' THEN 'jewelry-floral'
      WHEN 'jewelry' THEN 'jewelry-floral'
      WHEN 'engagement' THEN 'indian-traditional'
      WHEN 'full-hand' THEN 'indian-traditional'
      WHEN 'feet' THEN 'indian-traditional'
      WHEN 'back-hand' THEN 'arabic'
      ELSE category_slug
    END
    WHERE category_slug IN ('minimal', 'modern', 'floral', 'jewelry', 'engagement', 'full-hand', 'feet', 'back-hand');

    INSERT INTO artist_services(artist_id, category_slug)
    SELECT artist_id,
           CASE category_slug
             WHEN 'minimal' THEN 'minimal-modern'
             WHEN 'modern' THEN 'minimal-modern'
             WHEN 'floral' THEN 'jewelry-floral'
             WHEN 'jewelry' THEN 'jewelry-floral'
             WHEN 'engagement' THEN 'indian-traditional'
             WHEN 'full-hand' THEN 'indian-traditional'
             WHEN 'feet' THEN 'indian-traditional'
             WHEN 'back-hand' THEN 'arabic'
             ELSE category_slug
           END
    FROM artist_services
    WHERE category_slug IN ('minimal', 'modern', 'floral', 'jewelry', 'engagement', 'full-hand', 'feet', 'back-hand')
    ON CONFLICT DO NOTHING;

    DELETE FROM artist_services
    WHERE category_slug IN ('minimal', 'modern', 'floral', 'jewelry', 'engagement', 'full-hand', 'feet', 'back-hand');

    UPDATE design_categories
    SET active = false
    WHERE slug NOT IN ('arabic', 'indian-traditional', 'bridal', 'mandala', 'minimal-modern', 'jewelry-floral');

    UPDATE designs
    SET supported_placements = CASE
      WHEN category_slug = 'bridal' THEN ARRAY['bridal_full_arm', 'bridal_full_feet']
      WHEN region = 'palm' THEN ARRAY['front_palm']
      WHEN region = 'back' THEN ARRAY['back_palm']
      WHEN region = 'palm_back' THEN ARRAY['front_palm', 'back_palm']
      WHEN region = 'feet' THEN ARRAY['feet']
      ELSE ARRAY['front_palm']
    END
    WHERE cardinality(supported_placements) = 0;

    INSERT INTO category_placement_rates(category_slug, placement_code, unit_mode, price_paise, duration_minutes, active)
    VALUES
      -- Arabic: Palm ₹200/side, Wrist ₹350/side, Arm ₹450/side, Feet ₹250/side, Half Leg ₹400/side
      ('arabic', 'front_palm', 'per_side', 20000, 30, true),
      ('arabic', 'back_palm', 'per_side', 20000, 30, true),
      ('arabic', 'front_wrist', 'per_side', 35000, 40, true),
      ('arabic', 'back_wrist', 'per_side', 35000, 40, true),
      ('arabic', 'front_arm', 'per_side', 45000, 50, true),
      ('arabic', 'back_arm', 'per_side', 45000, 50, true),
      ('arabic', 'feet', 'per_side', 25000, 35, true),
      ('arabic', 'half_leg', 'per_side', 40000, 50, true),
      -- Indian Traditional: Palm ₹250/side, Wrist ₹400/side, Arm ₹600/side, Feet ₹350/side, Half Leg ₹500/side
      ('indian-traditional', 'front_palm', 'per_side', 25000, 40, true),
      ('indian-traditional', 'back_palm', 'per_side', 25000, 40, true),
      ('indian-traditional', 'front_wrist', 'per_side', 40000, 50, true),
      ('indian-traditional', 'back_wrist', 'per_side', 40000, 50, true),
      ('indian-traditional', 'front_arm', 'per_side', 60000, 60, true),
      ('indian-traditional', 'back_arm', 'per_side', 60000, 60, true),
      ('indian-traditional', 'feet', 'per_side', 35000, 45, true),
      ('indian-traditional', 'half_leg', 'per_side', 50000, 60, true),
      -- Mandala: ₹100/side
      ('mandala', 'front_palm', 'per_side', 10000, 25, true),
      ('mandala', 'back_palm', 'per_side', 10000, 25, true),
      ('mandala', 'front_wrist', 'per_side', 10000, 25, true),
      ('mandala', 'back_wrist', 'per_side', 10000, 25, true),
      ('mandala', 'front_arm', 'per_side', 10000, 30, true),
      ('mandala', 'back_arm', 'per_side', 10000, 30, true),
      ('mandala', 'feet', 'per_side', 10000, 25, true),
      ('mandala', 'half_leg', 'per_side', 10000, 35, true),
      -- Minimalistic & Modern: ₹150/side
      ('minimal-modern', 'front_palm', 'per_side', 15000, 25, true),
      ('minimal-modern', 'back_palm', 'per_side', 15000, 25, true),
      ('minimal-modern', 'front_wrist', 'per_side', 15000, 25, true),
      ('minimal-modern', 'back_wrist', 'per_side', 15000, 25, true),
      ('minimal-modern', 'front_arm', 'per_side', 15000, 30, true),
      ('minimal-modern', 'back_arm', 'per_side', 15000, 30, true),
      ('minimal-modern', 'feet', 'per_side', 15000, 25, true),
      ('minimal-modern', 'half_leg', 'per_side', 15000, 35, true),
      -- Jewelry & Floral: ₹100/side
      ('jewelry-floral', 'front_palm', 'per_side', 10000, 25, true),
      ('jewelry-floral', 'back_palm', 'per_side', 10000, 25, true),
      ('jewelry-floral', 'front_wrist', 'per_side', 10000, 25, true),
      ('jewelry-floral', 'back_wrist', 'per_side', 10000, 25, true),
      ('jewelry-floral', 'front_arm', 'per_side', 10000, 30, true),
      ('jewelry-floral', 'back_arm', 'per_side', 10000, 30, true),
      ('jewelry-floral', 'feet', 'per_side', 10000, 25, true),
      ('jewelry-floral', 'half_leg', 'per_side', 10000, 35, true),
      -- Bridal: Full Arm ₹4,000, Both Feet ₹1,200 (combined package ₹5,200)
      ('bridal', 'bridal_full_arm', 'pair_package', 400000, 240, true),
      ('bridal', 'bridal_full_feet', 'pair_package', 120000, 90, true),
      ('bridal', 'half_leg', 'per_side', 80000, 60, false)
    ON CONFLICT (category_slug, placement_code) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM category_bundle_rules WHERE category_slug = 'bridal') THEN
      INSERT INTO category_bundle_rules(category_slug, label, required_placements, bundle_price_paise, duration_minutes, active)
      VALUES ('bridal', 'Bridal Full Arm & Both Feet Package', ARRAY['bridal_full_arm', 'bridal_full_feet'], 520000, 330, true);
    END IF;

    UPDATE designs d
    SET base_price_paise = sub.min_price
    FROM (
      SELECT d2.id,
             COALESCE(MIN(r.price_paise), d2.base_price_paise) AS min_price
      FROM designs d2
      LEFT JOIN category_placement_rates r
        ON r.category_slug = d2.category_slug
       AND r.active
       AND r.placement_code = ANY(d2.supported_placements)
      WHERE d2.category_slug IN ('arabic', 'indian-traditional', 'bridal', 'mandala', 'minimal-modern', 'jewelry-floral')
      GROUP BY d2.id, d2.base_price_paise
    ) sub
    WHERE d.id = sub.id;
  END IF;
END $$;

INSERT INTO settings(key, value)
VALUES ('platform_margin_bp', '1500'::jsonb)
ON CONFLICT (key) DO UPDATE
SET value = CASE WHEN settings.value = '2000'::jsonb THEN '1500'::jsonb ELSE settings.value END;

INSERT INTO settings(key, value)
VALUES ('advance_percent', '30'::jsonb)
ON CONFLICT (key) DO NOTHING;
