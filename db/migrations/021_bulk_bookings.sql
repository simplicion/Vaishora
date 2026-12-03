-- Bulk booking groups: allows checking out multiple designs (from multiple artists) in one order & one payment.
-- Add-only and safe to re-run on live databases.

CREATE TABLE IF NOT EXISTS booking_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  access_token_hash text NOT NULL UNIQUE,
  idempotency_key text UNIQUE,
  customer_id uuid NOT NULL REFERENCES customers(id),
  coupon_id uuid REFERENCES coupons(id),
  subtotal_paise int NOT NULL,
  discount_paise int NOT NULL DEFAULT 0,
  fee_paise int NOT NULL DEFAULT 0,
  tax_paise int NOT NULL DEFAULT 0,
  total_paise int NOT NULL,
  advance_paise int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (advance_paise <= total_paise)
);

CREATE INDEX IF NOT EXISTS booking_groups_customer_idx ON booking_groups(customer_id, created_at DESC);
ALTER TABLE booking_groups ENABLE ROW LEVEL SECURITY;

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS group_id uuid REFERENCES booking_groups(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS bookings_group_idx ON bookings(group_id) WHERE group_id IS NOT NULL;

ALTER TABLE payments
  ALTER COLUMN booking_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS booking_group_id uuid REFERENCES booking_groups(id);

CREATE INDEX IF NOT EXISTS payments_group_idx ON payments(booking_group_id) WHERE booking_group_id IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'payments_target_check'
  ) THEN
    ALTER TABLE payments
      ADD CONSTRAINT payments_target_check
      CHECK (booking_id IS NOT NULL OR booking_group_id IS NOT NULL);
  END IF;
END $$;
