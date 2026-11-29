-- Add facebook and youtube columns to artists table
ALTER TABLE artists
  ADD COLUMN IF NOT EXISTS facebook TEXT,
  ADD COLUMN IF NOT EXISTS youtube TEXT;
