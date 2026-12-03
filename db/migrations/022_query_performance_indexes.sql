-- Migration 022: Comprehensive Composite & Partial Indexes for Zero-Latency Dashboard, Portal, and Catalog Queries

-- 1. Bookings: partial index for expired hold sweeps, status/starts_at for admin/artist dashboards, and group_id for bulk orders
CREATE INDEX IF NOT EXISTS idx_bookings_pending_hold
  ON bookings(hold_expires_at)
  WHERE status = 'pending_payment';

CREATE INDEX IF NOT EXISTS idx_bookings_status_starts
  ON bookings(status, starts_at);

CREATE INDEX IF NOT EXISTS idx_bookings_group_starts
  ON bookings(group_id, starts_at, created_at)
  WHERE group_id IS NOT NULL;

-- 2. Designs & media: artist portal counts, admin verification badge partial index, and public catalog composite index
CREATE INDEX IF NOT EXISTS idx_designs_artist_status_review
  ON designs(artist_id, status, review_status);

CREATE INDEX IF NOT EXISTS idx_designs_pending_review
  ON designs(id)
  WHERE review_status = 'pending' OR pending_changes IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_designs_public_active
  ON designs(category_slug, featured, sort)
  WHERE status = 'active' AND review_status = 'approved';

CREATE INDEX IF NOT EXISTS idx_design_photos_design_sort
  ON design_photos(design_id, sort);

CREATE INDEX IF NOT EXISTS idx_design_assets_design_kind
  ON design_assets(design_id, kind);

CREATE INDEX IF NOT EXISTS idx_booking_items_booking_sort
  ON booking_items(booking_id, sort);

-- 3. Artist ledger & payout requests: fast artist balance, monthly margin, and admin payout badge
CREATE INDEX IF NOT EXISTS idx_artist_ledger_artist_kind
  ON artist_ledger(artist_id, kind, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_artist_ledger_kind_created
  ON artist_ledger(kind, created_at);

CREATE INDEX IF NOT EXISTS idx_payout_requests_artist_status
  ON payout_requests(artist_id, status);

-- 4. Support tickets: admin open badge and artist awaiting_reply badge
CREATE INDEX IF NOT EXISTS idx_support_tickets_status
  ON support_tickets(status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_artist_status
  ON support_tickets(artist_id, status, updated_at DESC);

-- 5. Payments: fast checkout order lookup, group payment lookup, and admin payment totals
CREATE INDEX IF NOT EXISTS idx_payments_status
  ON payments(status);

CREATE INDEX IF NOT EXISTS idx_payments_booking_id
  ON payments(booking_id, status, created_at DESC)
  WHERE booking_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_group_id
  ON payments(booking_group_id, status, created_at DESC)
  WHERE booking_group_id IS NOT NULL;
