-- Migration 015: Ensure all active artists have service areas, categories, and availability
-- Resolves "no artist available" for artists approved prior to auto-assignment.

-- 1. Ensure all active artists have at least all active localities if they have none configured
INSERT INTO artist_service_areas (artist_id, locality_id)
SELECT a.id, l.id
FROM artists a
CROSS JOIN localities l
WHERE a.status = 'active'
  AND l.active = true
  AND NOT EXISTS (
    SELECT 1 FROM artist_service_areas sa WHERE sa.artist_id = a.id
  )
ON CONFLICT DO NOTHING;

-- 2. Ensure all active artists have all active categories if they have none configured
INSERT INTO artist_services (artist_id, category_slug)
SELECT a.id, c.slug
FROM artists a
CROSS JOIN design_categories c
WHERE a.status = 'active'
  AND c.active = true
  AND NOT EXISTS (
    SELECT 1 FROM artist_services s WHERE s.artist_id = a.id
  )
ON CONFLICT DO NOTHING;

-- 3. Ensure all active artists have default working hours (Mon-Sat 10:00 to 19:00) if they have none configured
INSERT INTO artist_availability (artist_id, weekday, start_minute, end_minute)
SELECT a.id, d.weekday, 600, 1140
FROM artists a
CROSS JOIN (VALUES (1), (2), (3), (4), (5), (6)) AS d(weekday)
WHERE a.status = 'active'
  AND NOT EXISTS (
    SELECT 1 FROM artist_availability av WHERE av.artist_id = a.id
  )
ON CONFLICT DO NOTHING;
