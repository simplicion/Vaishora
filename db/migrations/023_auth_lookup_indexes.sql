-- Migration 023: indexes for the lookups that run on EVERY signed-in request.
--
-- Measured on production (Dec 2026): dashboard queries execute in 0.06–0.18 ms; the largest table
-- has under 100 rows, so these indexes are not today's latency fix (that was network round trips
-- and connection handling). They keep per-request auth O(log n) as artists/customers grow.

-- currentUser() / currentArtist(): sessions JOIN users JOIN artists ON artists.user_id = users.id
CREATE INDEX IF NOT EXISTS idx_artists_user_id ON artists (user_id) WHERE user_id IS NOT NULL;

-- currentArtist() for artists signed in with their customer account matches LOWER(TRIM(email)),
-- which the plain artists_email_idx cannot serve.
CREATE INDEX IF NOT EXISTS idx_artists_email_normalized ON artists (LOWER(TRIM(email))) WHERE email IS NOT NULL;

-- Expired-session cleanup runs on every sign-in.
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);
CREATE INDEX IF NOT EXISTS idx_customer_sessions_expires_at ON customer_sessions (expires_at);
