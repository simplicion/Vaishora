---
name: vaishora-seo
description: Use when adding or changing any public VAISHORA page (designs, artists, categories, Hyderabad areas, price list, guides, home, about, contact), its metadata, structured data, sitemap, robots, llms.txt, or writing guide content — keeps SEO/AEO/GEO consistent with the project's rules.
---

# VAISHORA SEO / AEO / GEO

Read `docs/seo/SEO-PRINCIPLES.md` (rules) and `docs/seo/SEO-PLAN.md` (status and roadmap) first.

## Building blocks (reuse, don't re-implement)
- `src/server/seo.ts`: `abs`, `clip`, `rupees`, `breadcrumbSchema`, `faqSchema`, `businessSchema`,
  `websiteSchema`, `BUSINESS_ID`, `WEBSITE_ID`, `isPublicArtist`, `localitySlug`, `designDescription`.
- `src/components/site/Breadcrumbs.tsx`: visible trail + BreadcrumbList JSON-LD. Use on every page below Home.
- `src/components/site/SiteSchema.tsx`: business + website entity, already in `(site)/layout.tsx`.
- `src/components/site/JsonLd.tsx`: renders JSON-LD safely.
- `src/lib/guides.ts`: guide content (quick answer, sections, FAQs, related links, real dates).

## New public page checklist
1. `metadata` / `generateMetadata`: unique title (primary phrase first, ≤ ~60 chars), description
   (≤ 158 chars), `alternates.canonical`, `openGraph.url`. Not-found branch returns `robots: { index: false }`.
2. One H1 with the primary phrase. `<Breadcrumbs>` near the top.
3. JSON-LD matching visible content only; reference the business by `{ "@id": abs(BUSINESS_ID) }`.
4. Any FAQ: one array feeds both the visible `<dl>` and `faqSchema()`.
5. Numbers (prices, counts, %) come from `cached*()` data or settings — never hard-coded.
6. Add the URL to `src/app/sitemap.ts` (and `llms.txt` if it is a key page) and link it from a hub or the footer.
7. If the page could be thin (no real artists/designs), make it `noindex, follow` and leave it out of the sitemap.

## Never
Invent reviews, ratings, prices, stats, addresses or "best/#1" claims · create area or keyword pages
without real inventory · change dates without real edits · treat robots.txt as access control.

## Verify
`npx tsc --noEmit`, `npx eslint <files>`, then fetch the page from the dev server and check: one H1,
canonical, JSON-LD parses (`python -c "import json"` on each `application/ld+json` block).
