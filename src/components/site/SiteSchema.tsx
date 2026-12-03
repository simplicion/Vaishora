import { JsonLd } from "@/components/site/JsonLd";
import { cachedArtists, cachedSettings } from "@/server/cached";
import { businessSchema, isPublicArtist, websiteSchema } from "@/server/seo";

/**
 * Business + WebSite entities on every public page, so `provider` / `seller` / `publisher`
 * references (`/#business`) on designs, artists, localities and guides resolve on the same page.
 * Service areas come from the localities real artists actually serve.
 */
export async function SiteSchema() {
  const [s, artists] = await Promise.all([cachedSettings(), cachedArtists()]);
  const served = [...new Set(artists.filter(isPublicArtist).flatMap((a) => a.localities))].sort();
  return <JsonLd data={[businessSchema({ phone: s.support.phone, email: s.support.email, localities: served }), websiteSchema()]} />;
}
