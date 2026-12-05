-- Support artist custom fixed pricing mode vs platform placement-based pricing.
ALTER TABLE designs
  ADD COLUMN IF NOT EXISTS pricing_mode TEXT NOT NULL DEFAULT 'platform'
  CHECK (pricing_mode IN ('platform', 'custom'));
