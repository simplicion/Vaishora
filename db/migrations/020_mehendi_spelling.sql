-- Standardize seeded user-facing copy from "Mehndi" to "Mehendi".
UPDATE pricing_rules
   SET label = 'Feet mehendi (pair)'
 WHERE code = 'addon_feet' AND label = 'Feet mehndi (pair)';

UPDATE hero_slides
   SET title = replace(title, 'Mehndi', 'Mehendi')
 WHERE title LIKE '%Mehndi%';

UPDATE hero_slides
   SET title = replace(title, 'mehndi', 'mehendi')
 WHERE title LIKE '%mehndi%';

UPDATE hero_slides
   SET subtitle = replace(replace(subtitle, 'Mehndi', 'Mehendi'), 'mehndi', 'mehendi')
 WHERE subtitle ILIKE '%mehndi%';
