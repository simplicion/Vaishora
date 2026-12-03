import "server-only";
import { siteUrl } from "./env";

// Search and social-preview helpers. Text is written to read well in a Google result and a WhatsApp /
// Instagram / X preview card, and stays true over time (no dates or "new" claims): evergreen.

export const SITE_NAME = "VAISHORA";
export const CITY = "Hyderabad";

export const abs = (path: string) => (/^https?:\/\//.test(path) ? path : `${siteUrl()}${path.startsWith("/") ? "" : "/"}${path}`);

export function clip(text: string, max = 158) {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20))}…`;
}

const REGION_TEXT: Record<string, string> = { palm: "palm", back: "back of the hand", palm_back: "palm and back of the hand", feet: "feet" };

export function designDescription(d: { name: string; category_name: string; description: string; region: string; base_price_paise: number; artist_name?: string | null }) {
  const price = `₹${Math.round(d.base_price_paise / 100).toLocaleString("en-IN")}`;
  const by = d.artist_name ? ` by ${d.artist_name}` : "";
  return clip(`${d.name}${by}: ${d.category_name.toLowerCase()} mehendi design for the ${REGION_TEXT[d.region] ?? "hands"}, from ${price}. ${d.description} Book a mehendi artist at home in ${CITY}.`);
}

/** Best image for previews: real photo, else fitted hand photo, else henna artwork. */
export function designImage(d: { photos?: string[]; assets: Record<string, string | undefined> }) {
  return d.photos?.[0] ?? d.assets.palm_photo ?? d.assets.back_photo ?? d.assets.palm ?? d.assets.back ?? d.assets.feet ?? null;
}

/** Stable entity ids so every page's structured data points at the same business and website. */
export const BUSINESS_ID = "/#business";
export const WEBSITE_ID = "/#website";

export type Crumb = { name: string; path: string };

/** schema.org BreadcrumbList; always starts at Home. */
export function breadcrumbSchema(crumbs: Crumb[]) {
  const all = [{ name: "Home", path: "/" }, ...crumbs];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: all.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: abs(c.path) })),
  };
}

export function faqSchema(faqs: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

/**
 * The business entity (one definition, rendered on every public page). Only facts the business
 * controls go here: no street address is invented (VAISHORA is a service-area business that travels
 * to customers), and `sameAs` lists only official profiles configured in the environment.
 */
export function businessSchema(opts: { phone?: string; email?: string; localities?: string[] }) {
  const sameAs = [process.env.NEXT_PUBLIC_INSTAGRAM_URL, process.env.NEXT_PUBLIC_FACEBOOK_URL, process.env.NEXT_PUBLIC_YOUTUBE_URL, process.env.NEXT_PUBLIC_LINKEDIN_URL].filter(
    (x): x is string => !!x && /^https:\/\//.test(x),
  );
  return {
    "@context": "https://schema.org",
    "@type": "BeautySalon",
    "@id": abs(BUSINESS_ID),
    name: SITE_NAME,
    alternateName: "Vaishora",
    slogan: "Beauty, made personal.",
    url: abs("/"),
    logo: { "@type": "ImageObject", url: abs("/brand/emblem.png") },
    image: abs("/opengraph-image"),
    description: `${SITE_NAME} is an online booking platform for verified at-home mehendi (henna) artists in ${CITY}, India: bridal, Arabic, Indian traditional, mandala, jewelry & floral and minimal mehendi, with 3D design previews and itemised prices shown before booking.`,
    knowsAbout: ["Mehendi", "Henna", "Bridal mehendi", "Arabic mehendi", "Mandala mehendi", "Indian traditional mehendi"],
    areaServed: [
      { "@type": "City", name: CITY, containedInPlace: { "@type": "State", name: "Telangana" } },
      ...(opts.localities ?? []).map((l) => ({ "@type": "Place", name: `${l}, ${CITY}` })),
    ],
    address: { "@type": "PostalAddress", addressLocality: CITY, addressRegion: "Telangana", addressCountry: "IN" },
    priceRange: "₹₹",
    currenciesAccepted: "INR",
    paymentAccepted: "UPI, Credit Card, Debit Card, Net Banking",
    ...(opts.phone ? { telephone: opts.phone } : {}),
    ...(opts.email ? { email: opts.email } : {}),
    ...(opts.phone || opts.email
      ? { contactPoint: { "@type": "ContactPoint", contactType: "customer support", areaServed: "IN", ...(opts.phone ? { telephone: opts.phone } : {}), ...(opts.email ? { email: opts.email } : {}) } }
      : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

export function websiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": abs(WEBSITE_ID),
    name: SITE_NAME,
    url: abs("/"),
    inLanguage: "en-IN",
    publisher: { "@id": abs(BUSINESS_ID) },
  };
}

/** Real (non-demo, published) artists — the only ones that make a page worth indexing. */
export function isPublicArtist(a: { is_demo: boolean; is_published: boolean }) {
  return !a.is_demo && a.is_published;
}

export const rupees = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;

/** Deterministic URL slug for a Hyderabad locality name (e.g. "Jubilee Hills" -> "jubilee-hills"). */
export function localitySlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
