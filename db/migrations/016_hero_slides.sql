-- Migration 016: Hero carousel media management (images, videos, HLS streams)
-- Allows administrators to manage, sort, and configure auto-playing hero media.

CREATE TABLE IF NOT EXISTS hero_slides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT,
  subtitle TEXT,
  media_type VARCHAR(20) NOT NULL DEFAULT 'image', -- 'image' | 'video'
  media_url TEXT NOT NULL,
  poster_url TEXT,
  hls_url TEXT,
  cta_label TEXT,
  cta_link TEXT,
  sort INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  autoplay BOOLEAN NOT NULL DEFAULT true,
  loop_video BOOLEAN NOT NULL DEFAULT true,
  muted BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hero_slides_active_sort ON hero_slides (active, sort);

-- Seed initial slides if table is newly created
INSERT INTO hero_slides (title, subtitle, media_type, media_url, poster_url, sort, active, autoplay, loop_video, muted)
VALUES
  (
    'Bridal & Celebration Mehndi',
    'Handcrafted henna artistry by verified Hyderabad professionals',
    'video',
    'https://assets.mixkit.co/videos/preview/mixkit-applying-henna-to-a-woman-hand-42045-large.mp4',
    'https://images.unsplash.com/photo-1595085610896-fb31c7e9465c?auto=format&fit=crop&w=1200&q=80',
    0,
    true,
    true,
    true,
    true
  ),
  (
    'Contemporary & Arabic Strokes',
    'Bold florals and intricate details tailored for every celebration',
    'image',
    'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1200&q=80',
    NULL,
    1,
    true,
    false,
    false,
    true
  ),
  (
    'Traditional Intricate Indian Mehndi',
    'From fingertips to elbows with bespoke motifs and dark stain promise',
    'image',
    'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&q=80',
    NULL,
    2,
    true,
    false,
    false,
    true
  )
ON CONFLICT DO NOTHING;
