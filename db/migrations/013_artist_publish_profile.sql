-- Adds is_published toggle for artist profiles.
-- Verified artists can publish/unpublish their profile to control their visibility on the public site.
ALTER TABLE artists
ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_artists_public_published
ON artists (status, is_published)
WHERE status = 'active' AND is_published = true;
