-- Unique index for artist phone numbers.
-- Ensures each artist account has a unique Indian mobile number, preventing duplicate phone registrations.
CREATE UNIQUE INDEX IF NOT EXISTS artists_phone_idx ON artists (phone);
