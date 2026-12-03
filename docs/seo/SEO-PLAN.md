# VAISHORA — SEO, AEO & GEO implementation plan (Hyderabad)

Audit date: 2026-12-03 · Audited: code at `main` (incl. 288297e "Hyderabad SEO foundation") and the
live site https://www.vaishora.com. Principles: [`SEO-PRINCIPLES.md`](./SEO-PRINCIPLES.md).

Status keys: ✅ done in code · 🔧 done in this change · 🧑 manual / business action · ⏭ next phase

---

## 1. Audit — what was found

### Already in place (verified)
- ✅ Server-rendered public pages (Next 16, Cache Components) — content is in the HTML crawlers get.
- ✅ Per-page titles, descriptions, canonicals, OG/Twitter cards, default OG image.
- ✅ `robots.ts`, `sitemap.ts` (with image + video entries), `llms.txt`.
- ✅ Private routes send `X-Robots-Tag: noindex` and are disallowed in robots.txt.
- ✅ Product / ProfessionalService / FAQ / Breadcrumb JSON-LD; category and Hyderabad area pages.

### Gaps found (live-verified) and what was done
| # | Severity | Gap | Fix |
|---|---|---|---|
| 1 | Critical | `vaishora.com` and `http://` served 200 duplicates of `www` (no redirect) | 🔧 Edge 301/308 → `https://www.vaishora.com` |
| 2 | Critical | `admin.` and `artist.vaishora.com` served the whole storefront, robots.txt allowed all | 🔧 Portal hosts: robots `Disallow: /` + `X-Robots-Tag: noindex` |
| 3 | High | `vaishora.vercel.app` (origin) indexable duplicate | 🔧 `noindex` header when hit directly (not via edge) |
| 4 | High | 13 of 24 area pages had zero artists and filler copy → doorway-page risk | 🔧 `noindex, follow` + out of sitemap until a real artist serves the area; served areas get real price tables, artist names, data-driven FAQs |
| 5 | High | Homepage H1 = brand slogan only; primary phrase not in H1 | 🔧 H1 now includes "Mehendi artists in Hyderabad" (same visual) and a keyword-led title |
| 6 | High | Business entity only on home; `/#business` references on other pages dangled | 🔧 `SiteSchema` (business + website) on every public page; richer entity (logo, areas served from real data, contact, sameAs via env) |
| 7 | High | No price page — the #1 commercial query ("mehendi price in Hyderabad") had no target | 🔧 `/mehendi-price-hyderabad` from the live rate card (OfferCatalog + FAQ) |
| 8 | High | No informational / AEO content | 🔧 `/guides` + 5 guides with quick answers, FAQ, Article schema |
| 9 | Medium | Breadcrumbs were a single "All designs" link; design breadcrumb skipped category | 🔧 `<Breadcrumbs>` (visible + JSON-LD) on design, category, artist, area, hub, price, guides |
| 10 | Medium | Weak internal linking (design ↛ category/areas, artist ↛ areas, footer ↛ areas) | 🔧 Linked design → category + areas, artist → areas, area → styles + price list, footer → areas/prices/guides |
| 11 | Medium | Legal pages had no canonical | 🔧 Added |
| 12 | Medium | Home FAQ schema duplicated by hand from visible FAQ (drift risk) | 🔧 Single `HOME_FAQS` source |
| 13 | Low | `/artists` H1 "Artists", `/designs` H1 "Mehendi designs" | 🔧 Keyword H1s |
| 14 | Low | llms.txt was a link list | 🔧 Live fact sheet (service, area, prices, payment, policies, guides) |
| 15 | Medium | Legal pages show "Draft for review… not reviewed by a lawyer" on the live site — hurts trust (E-E-A-T) | 🧑 Get legal review, remove banner |
| 16 | Medium | `userScalable: false` / `maximumScale: 1` on live → Lighthouse accessibility failure | 🧑 Product decision (kept); consider allowing zoom |
| 17 | Low | Unknown slugs return HTTP 200 + `noindex` (streamed `notFound`) — not harmful, not ideal | ⏭ Prerender known slugs via `generateStaticParams` |
| 18 | Info | Only 1 published artist, 10 designs — authority is limited by inventory | 🧑 Onboard artists across all zones (biggest ranking lever) |

---

## 2. Deploy checklist for this change
1. Deploy the app (Vercel) **and** the edge worker: `cd cloudflare && npx wrangler deploy`.
2. Confirm Google OAuth has `https://www.vaishora.com/api/auth/google/callback` registered (apex now redirects to www).
3. Verify:
   - `curl -I http://vaishora.com/` → `301` to `https://www.vaishora.com/`
   - `curl https://admin.vaishora.com/robots.txt` → `Disallow: /`
   - `curl -I https://vaishora.vercel.app/` → `x-robots-tag: noindex…`
4. Validate pages in Google's Rich Results Test and validator.schema.org: `/`, a design, a category, an artist, a served area, `/mehendi-price-hyderabad`, a guide.
5. Search Console: resubmit `https://www.vaishora.com/sitemap.xml`; URL-inspect `/`, `/mehendi-price-hyderabad`, `/guides`.

---

## 3. Phase 1 — Off-site foundations (🧑, start now, biggest local impact)
- **Google Business Profile** (service-area business, category "Mehndi designer" / "Henna artist",
  service area = Hyderabad zones, no street address shown if none, website = www, booking link, photos
  from real bookings, weekly posts). This is what puts VAISHORA in the Hyderabad local pack and Maps.
- Ask every completed booking for a Google review (the review cron already emails customers — add a
  "also review us on Google" link once the profile exists).
- Search Console + Bing Webmaster Tools (import from GSC) verified for `www.vaishora.com`.
- Set `NEXT_PUBLIC_INSTAGRAM_URL` (and Facebook / YouTube / LinkedIn if real) — they flow into `sameAs`.
- Consistent NAP: same name "VAISHORA", phone, email and description on Instagram, GBP, JustDial,
  Sulekha, WedMeGood, ShaadiSaga, Facebook. No fake listings or bought links.

## 4. Phase 2 — Inventory & content (⏭ next 4–8 weeks)
- Onboard artists in every zone (West: Gachibowli/Kondapur/Madhapur; Central: Banjara/Jubilee Hills;
  North: Kompally/Secunderabad; East: Uppal/LB Nagar; Old City: Charminar/Tolichowki). Each one lights
  up its area pages automatically.
- Artist profiles: require a 120+ word bio, real photo, 6+ portfolio photos, specialties, years — the
  profile page is the artist's ranking asset.
- Designs: descriptions of 60+ words written by the artist (style, motifs, occasion, time taken).
- Guides (add 1–2 per month, each targeting one real question): "Mehendi designs for Karwa Chauth",
  "How long does mehendi take?", "Mehendi for kids", "Engagement mehendi", "Feet mehendi designs",
  "Organic henna vs cone henna". Follow the rules at the top of `src/lib/guides.ts`.
- Real customer photos (with consent) on design pages; video reels as YouTube embeds (video sitemap is ready).

## 5. Phase 3 — Technical depth (⏭)
- `generateStaticParams` for designs, artists, categories, areas (prerender + true 404s).
- `lastModified` in sitemap from DB `updated_at` for designs and artists.
- IndexNow key route + ping on design/artist publish (Bing, Yandex; Google ignores it).
- Per-design and per-artist OG images (`opengraph-image.tsx` in those segments).
- Review schema per design when reviews link to designs; `AggregateRating` only from real reviews.
- `next/image` (or explicit width/height) for card images to remove CLS; check LCP on the hero video carousel.
- CI SEO check script: every sitemap URL returns 200, has one H1, a canonical equal to itself, and valid JSON-LD.

## 6. Phase 4 — Authority (🧑 ongoing)
- Local PR: Hyderabad wedding blogs, venue partnerships (link from venue vendor lists), bridal
  boutiques, college fests. Editorial links only.
- Artist-side: every artist links their Instagram bio to their VAISHORA profile.
- Collaborations with Hyderabad wedding photographers who credit the mehendi artist with a link.

## 7. Measurement
| What | Where | Target |
|---|---|---|
| Impressions/clicks for "mehendi artist hyderabad", "mehendi price hyderabad", "bridal mehendi hyderabad", "mehendi artist [area]" | Search Console → Queries | Growing monthly |
| Indexed pages vs sitemap | Search Console → Pages | All sitemap URLs indexed |
| Local pack / Maps | GBP insights | Calls, website clicks, direction requests |
| Conversions | GA4 event `booking_paid` by landing page | Organic share rising |
| AI answers | Monthly: ask ChatGPT search, Perplexity, Google AI Mode, Copilot: "best mehendi artist in Hyderabad at home", "mehendi price in Hyderabad", "bridal mehendi artist Kondapur". Record mentioned? cited URL? accurate? | Mentioned and accurately described |
| Core Web Vitals | Search Console → CWV, PageSpeed Insights | LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1 |

## 8. What we deliberately do **not** do
Doorway pages per area without artists · keyword-stuffed `keywords` meta as a ranking tactic (ignored
by Google) · fake reviews or ratings · bought links / PBNs / mass directory submissions · fake
"updated" dates · AI-generated filler guides · claiming "best"/"#1" without evidence.
