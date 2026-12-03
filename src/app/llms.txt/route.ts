import { cachedArtists, cachedCategories, cachedDesigns, cachedLocalities } from "@/server/cached";
import { abs, CITY, localitySlug, SITE_NAME } from "@/server/seo";
import type { StudioDesign } from "@/components/studio/types";

export async function GET() {
  const [categories, localities, artists, designs] = await Promise.all([
    cachedCategories(),
    cachedLocalities(),
    cachedArtists(),
    cachedDesigns(),
  ]);

  const activeDesigns = (designs as StudioDesign[]).filter((d) => d.status !== "unavailable");
  const publicArtists = artists.filter((a) => !a.is_demo);

  const lines = [
    `# ${SITE_NAME}`,
    `> Verified at-home mehendi (henna) artist booking platform in ${CITY}, India, with interactive 3D hand previews and transparent pricing.`,
    "",
    "## Key Pages",
    `- Home: ${abs("/")}`,
    `- All Mehendi Designs: ${abs("/designs")}`,
    `- Verified Mehendi Artists in ${CITY}: ${abs("/artists")}`,
    `- ${CITY} Service Areas: ${abs("/hyderabad")}`,
    `- About ${SITE_NAME}: ${abs("/about")}`,
    `- Become an Artist: ${abs("/become-an-artist")}`,
    `- Contact: ${abs("/contact")}`,
    "",
    "## Mehendi Categories",
    ...categories.map((c) => `- ${c.name}: ${abs(`/designs/category/${c.slug}`)}`),
    "",
    `## ${CITY} Localities Served`,
    ...localities.slice(0, 30).map((l) => `- ${l.name}, ${CITY}: ${abs(`/hyderabad/${localitySlug(l.name)}`)}`),
    "",
    `## Verified Artists (${publicArtists.length})`,
    ...publicArtists.slice(0, 30).map(
      (a) => `- ${a.name} (${a.specialties.slice(0, 3).join(", ") || "Mehendi"}): ${abs(`/artists/${a.slug}`)}`,
    ),
    "",
    `## Popular Designs (${activeDesigns.length} active)`,
    ...activeDesigns.slice(0, 30).map(
      (d) => `- ${d.name} (${d.category_name}, from ₹${Math.round(d.base_price_paise / 100)}): ${abs(`/designs/${d.slug}`)}`,
    ),
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
