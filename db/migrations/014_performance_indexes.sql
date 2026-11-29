-- Migration 014: High-Performance Database Indexes for Zero-Latency Lookups
-- Eliminates sequential table scans across artists, reviews, bookings, service areas, and customer accounts.

-- 1. Artist Portfolios: fast lookup by artist_id on artist profiles, admin artist view, and catalog cards
CREATE INDEX IF NOT EXISTS idx_artist_portfolios_artist_id
  ON artist_portfolios(artist_id, sort);

-- 2. Reviews: fast aggregation and lookups by artist and customer
CREATE INDEX IF NOT EXISTS idx_reviews_artist_id
  ON reviews(artist_id);

CREATE INDEX IF NOT EXISTS idx_reviews_customer_id
  ON reviews(customer_id);

CREATE INDEX IF NOT EXISTS idx_reviews_artist_status
  ON reviews(artist_id, status);

-- 3. Bookings: foreign key seeks and compound filter performance
CREATE INDEX IF NOT EXISTS idx_bookings_design_id
  ON bookings(design_id);

CREATE INDEX IF NOT EXISTS idx_bookings_locality_id
  ON bookings(locality_id);

CREATE INDEX IF NOT EXISTS idx_bookings_address_id
  ON bookings(address_id);

CREATE INDEX IF NOT EXISTS idx_bookings_customer_status
  ON bookings(customer_id, status);

CREATE INDEX IF NOT EXISTS idx_bookings_artist_status_starts
  ON bookings(artist_id, status, starts_at);

-- 4. Artist Service Areas: reverse index for locality-first lookups (essential for locality filtering & matching)
CREATE INDEX IF NOT EXISTS idx_artist_service_areas_locality
  ON artist_service_areas(locality_id, artist_id);

-- 5. Support Tickets: instant customer support ticket list & count
CREATE INDEX IF NOT EXISTS idx_support_tickets_customer_id
  ON support_tickets(customer_id, updated_at DESC);

-- 6. Notifications & Refunds: booking-level activity and refund status
CREATE INDEX IF NOT EXISTS idx_notifications_booking_id
  ON notifications(booking_id);

CREATE INDEX IF NOT EXISTS idx_refunds_booking_id
  ON refunds(booking_id);

CREATE INDEX IF NOT EXISTS idx_refunds_payment_id
  ON refunds(payment_id);

-- 7. Artists pending verification (speed up admin badge counts & verification queue)
CREATE INDEX IF NOT EXISTS idx_artists_status
  ON artists(status);

-- 8. Customer Addresses by locality
CREATE INDEX IF NOT EXISTS idx_customer_addresses_locality_id
  ON customer_addresses(locality_id);
