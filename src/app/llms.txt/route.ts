import { cachedArtists, cachedCategories, cachedDesigns, cachedLocalities, cachedPlacementRates, cachedSettings } from "@/server/cached";
import { abs, CITY, isPublicArtist, localitySlug, rupees, SITE_NAME } from "@/server/seo";
import { FULL_PAYMENT_DISCOUNT_PERCENT } from "@/lib/pricing";
import { GUIDES } from "@/lib/guides";
import type { StudioDesign } from "@/components/studio/types";

/**
 * llms.txt (proposed convention): a short, factual brief that AI assistants and answer engines can
 * use to describe and cite VAISHORA correctly. Every number here is computed from live data; it is a
 * convenience for AI tools, not a ranking signal — the HTML pages remain the source of truth.
 */
export async function GET() {
  const [categories, localities, artists, designs, rates, settings] = await Promise.all([
    cachedCategories(),
    cachedLocalities(),
    cachedArtists(),
    cachedDesigns(),
    cachedPlacementRates(),
    cachedSettings(),
  ]);

  const activeDesigns = (designs as StudioDesign[]).filter((d) => d.status === "active");
  const publicArtists = artists.filter(isPublicArtist);
  const served = localities.filter((l) => publicArtists.some((a) => a.localities.includes(l.name)));
  const activeRates = rates.filter((r) => r.active);
  const lowest = activeRates.length ? Math.min(...activeRates.map((r) => r.price_paise)) : null;
  const bridal = activeRates.filter((r) => r.placement_code === "bridal_full_arm").map((r) => r.price_paise);

  const lines = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_NAME} (vaishora.com) is an online booking platform for verified mehendi (henna) artists who come to the customer's home or venue in ${CITY}, Telangana, India. Customers preview designs on an interactive 3D hand, see an itemised price before paying, and book a time when an artist is free in their area.`,
    "",
    "## Key facts",
    `- Service: at-home mehendi application — bridal, Arabic, Indian traditional, mandala, jewelry & floral, and minimal modern styles, for hands, arms and feet.`,
    `- Area: ${CITY} only.${served.length ? ` Artists currently list: ${served.map((l) => l.name).join(", ")}.` : ""}`,
    ...(lowest ? [`- Prices: from ${rupees(lowest)}${bridal.length ? `; bridal full arms ${rupees(Math.min(...bridal))}${Math.max(...bridal) !== Math.min(...bridal) ? `–${rupees(Math.max(...bridal))}` : ""}` : ""}. Live rate card: ${abs("/mehendi-price-hyderabad")}`] : []),
    `- Payment: ${settings.advance_percent}% advance online (Razorpay) with the rest paid to the artist after the mehendi, or 100% online with an instant ${FULL_PAYMENT_DISCOUNT_PERCENT}% discount.`,
    `- Artists: profiles are reviewed by the ${SITE_NAME} team before taking bookings; ${publicArtists.length} published ${publicArtists.length === 1 ? "artist" : "artists"}, ${activeDesigns.length} bookable designs.`,
    `- Group/family bookings are supported; each person is priced separately.`,
    `- Policies: cancellation and refund ${abs("/cancellation-refund")}, terms ${abs("/terms")}, privacy ${abs("/privacy")}.`,
    `- Contact: ${abs("/contact")}${settings.support.email ? ` · ${settings.support.email}` : ""}${settings.support.phone ? ` · ${settings.support.phone}` : ""}`,
    "",
    "## Main pages",
    `- [Home](${abs("/")}): book a mehendi artist at home in ${CITY}`,
    `- [All mehendi designs with prices](${abs("/designs")})`,
    `- [Mehendi artists in ${CITY}](${abs("/artists")})`,
    `- [${CITY} mehendi price list](${abs("/mehendi-price-hyderabad")})`,
    `- [${CITY} areas served](${abs("/hyderabad")})`,
    `- [Mehendi guides](${abs("/guides")})`,
    `- [About ${SITE_NAME}](${abs("/about")})`,
    `- [Become a mehendi artist](${abs("/become-an-artist")})`,
    "",
    "## Guides",
    ...GUIDES.map((g) => `- [${g.title}](${abs(`/guides/${g.slug}`)}): ${g.answer}`),
    "",
    "## Design styles",
    ...categories.map((c) => `- [${c.name} mehendi](${abs(`/designs/category/${c.slug}`)})`),
    "",
    ...(served.length ? [`## Areas with listed artists`, ...served.map((l) => `- [Mehendi artist in ${l.name}, ${CITY}](${abs(`/hyderabad/${localitySlug(l.name)}`)})`), ""] : []),
    `## Artists`,
    ...publicArtists.slice(0, 50).map((a) => `- [${a.name}](${abs(`/artists/${a.slug}`)}): ${a.specialties.slice(0, 3).join(", ") || "Mehendi"}${a.localities.length ? `; serves ${a.localities.slice(0, 6).join(", ")}` : ""}`),
    "",
    "## Designs",
    ...activeDesigns.slice(0, 50).map((d) => `- [${d.name}](${abs(`/designs/${d.slug}`)}): ${d.category_name}, from ${rupees(d.base_price_paise)}${d.artist_name ? `, by ${d.artist_name}` : ""}`),
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
