-- Seed initial Meta Pixel ID into settings if not already configured by Admin.
INSERT INTO settings (key, value)
VALUES ('meta', '{"pixel_ids":["2414315859313049"],"capi_access_token":""}'::jsonb)
ON CONFLICT (key) DO NOTHING;
