-- Direct Google OAuth 2.0 + Email (Password & OTP Verification) Authentication.
-- Replaces external 180 Identity while keeping existing accounts intact.
-- Add-only: no table or column is dropped (safe on a live database).

-- ---------------------------------------------------------------- customers
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS google_sub text,
  ADD COLUMN IF NOT EXISTS password_hash text,
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS avatar_url text;

CREATE UNIQUE INDEX IF NOT EXISTS customers_google_sub_idx
  ON customers (google_sub) WHERE google_sub IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS customers_registered_email_idx
  ON customers (lower(email))
  WHERE email IS NOT NULL AND (google_sub IS NOT NULL OR email_verified_at IS NOT NULL OR password_hash IS NOT NULL);

-- ---------------------------------------------------------------- artists
ALTER TABLE artists
  ADD COLUMN IF NOT EXISTS google_sub text,
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS artists_google_sub_idx
  ON artists (google_sub) WHERE google_sub IS NOT NULL;

-- ---------------------------------------------------------------- email verification / OTP challenges
CREATE TABLE IF NOT EXISTS auth_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (email = lower(email)),
  purpose text NOT NULL CHECK (purpose IN ('signup', 'signin', 'reset')),
  code_hash text NOT NULL,
  name text NOT NULL DEFAULT '',
  password_hash text,
  attempts int NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_challenges_lookup_idx ON auth_challenges(email, purpose, created_at DESC);
ALTER TABLE auth_challenges ENABLE ROW LEVEL SECURITY;
