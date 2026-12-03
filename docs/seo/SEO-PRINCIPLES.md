# VAISHORA SEO / AEO / GEO principles

The rules every public page follows. Goal: be the most useful, most trustworthy answer for
"mehendi artist in Hyderabad" and the questions around it — for Google, Bing, and AI answer
engines (Google AI Overviews, ChatGPT search, Perplexity, Copilot, Gemini).

## 1. One site, one URL per page
- Canonical origin is **https://www.vaishora.com**. `http://` and `vaishora.com` 301 to it at the
  Cloudflare edge (`cloudflare/src/index.ts`). `admin.` / `artist.` hosts and the raw
  `*.vercel.app` origin are `noindex`.
- Every indexable page sets `alternates.canonical` (relative path; `metadataBase` = `siteUrl()`).
- Tracking parameters never create new pages; canonicals strip them.

## 2. Index only pages with real, unique value
- A page is indexable only when it has inventory or content nobody else has: a real artist, a real
  design, a real price table, an original guide.
- Area pages (`/hyderabad/[slug]`) are indexable **only when at least one published, non-demo artist
  serves the area**; otherwise `noindex, follow` and out of the sitemap/llms.txt. No doorway pages,
  no "studio-matched" filler, no keyword-swapped templates.
- Private surfaces (account, booking, checkout, portals, admin, API) are behind auth **and** send
  `X-Robots-Tag: noindex`. robots.txt is never treated as security.

## 3. Truth over claims
- Never invent reviews, ratings, prices, statistics, awards, addresses or "best in Hyderabad" claims.
- Numbers on pages (prices, counts, durations, advance %) come from the database or settings at
  render time — never hard-coded copies that can drift.
- Structured data must describe what is visible on the page. FAQ schema = the visible FAQ.
- `sameAs` only lists official profiles (env vars for the business; artist-provided socials).

## 4. Search intent → page map (one primary intent per URL, no cannibalisation)
| Intent | Example query | Page |
|---|---|---|
| Transactional, city | mehendi artist in Hyderabad, mehendi at home Hyderabad | `/` |
| Transactional, area | mehendi artist in Kondapur | `/hyderabad/[area]` |
| Commercial, style | bridal / Arabic mehendi designs Hyderabad | `/designs/category/[style]` |
| Commercial, price | mehendi price in Hyderabad, bridal mehendi cost | `/mehendi-price-hyderabad` |
| Navigational, artist | "[artist name] mehendi" | `/artists/[slug]` |
| Product | "[design name] mehendi design" | `/designs/[slug]` |
| Informational | how to make mehendi dark, Arabic vs Indian mehendi | `/guides/[slug]` |
| Partner | mehendi artist jobs Hyderabad | `/become-an-artist` |

## 5. On-page checklist (every public page)
- Unique `<title>` ≤ ~60 chars with the primary phrase first; unique meta description ≤ 158 chars.
- Exactly one H1 containing the primary phrase; logical H2/H3; question-style H2s where natural.
- Visible breadcrumbs via `<Breadcrumbs>` (renders BreadcrumbList JSON-LD too).
- Descriptive internal links: design → its category + areas; artist → areas; area → styles + price list;
  guides → categories/prices. No orphan pages: everything reachable from header/footer/hubs.
- Images: descriptive `alt` for content images, `alt=""` for decoration; real photos over artwork.

## 6. AEO / GEO writing rules
- Lead with a self-contained 40–70 word answer (guides have a "Quick answer" block).
- Then structured detail: short paragraphs, lists, tables (price tables are the most-cited asset).
- Use the entity's name and city explicitly ("VAISHORA artists in Hyderabad…"), not "we/our".
- Keep the brand description identical everywhere: *VAISHORA is an online booking platform for
  verified at-home mehendi artists in Hyderabad.*
- `llms.txt` is a generated fact sheet from live data; it supplements, never replaces, the HTML.

## 7. Structured data map
| Page | Types |
|---|---|
| Every public page | `BeautySalon` (`/#business`) + `WebSite` (`/#website`) — `SiteSchema` in `(site)/layout.tsx` |
| Home | `FAQPage` (from `HOME_FAQS`) |
| Design | `Product` + `Offer` (+ `VideoObject`), BreadcrumbList |
| Category | `CollectionPage` + `ItemList`, `FAQPage`, BreadcrumbList |
| Artist | `ProfessionalService` (+ `AggregateRating` only from real reviews, `sameAs`), BreadcrumbList |
| Area | `Service` (+ `AggregateOffer`), `FAQPage`, BreadcrumbList |
| Price list | `WebPage` + `OfferCatalog`, `FAQPage` |
| Guide | `Article` (author/publisher = business, real dates), `FAQPage` |

## 8. Freshness
- Update content when facts change; bump `updated` in `src/lib/guides.ts` only for real edits.
- Never fake `lastmod` or "updated today" dates.

## 9. Measure, don't guess
Search Console (queries, pages, indexing), Bing Webmaster Tools, GA4 conversions (booking paid),
Google Business Profile insights, and a monthly AI-answer check (see `SEO-PLAN.md` §7).
