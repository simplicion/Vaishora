import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import {
  listCategories,
  listCategoryBundleRules,
  listCategoryPlacementRates,
  listDesigns,
  listLocalities,
  listPlacementTypes,
  listPricingRules,
  listPublicArtists,
} from "./catalog";
import { listArtistPublishedReviews, listPublishedReviews, reviewSummary } from "./reviews";
import { getSettings } from "./settings";
import { listActiveHeroSlides } from "./hero-slides";
import { getFeatures } from "./features";

// Catalogue reads are cached and tagged; admin mutations call revalidateTag("catalog").

export async function cachedDesigns() {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  return listDesigns();
}

export async function cachedCategories() {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  return listCategories();
}

export async function cachedPlacementTypes() {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  return listPlacementTypes();
}

export async function cachedPlacementRates() {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  return listCategoryPlacementRates();
}

export async function cachedBundleRules() {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  return listCategoryBundleRules();
}

export async function cachedPricingRules() {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  return listPricingRules();
}

export async function cachedLocalities() {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  return listLocalities();
}

export async function cachedSettings() {
  "use cache";
  cacheTag("catalog");
  cacheLife("minutes");
  return getSettings();
}

export async function cachedArtists() {
  "use cache";
  cacheTag("artists");
  cacheLife("minutes");
  const s = await getSettings();
  return listPublicArtists({ includeDemo: s.allow_demo_artists });
}

export async function cachedPublishedReviews(limit = 9) {
  "use cache";
  cacheTag("reviews");
  cacheLife("minutes");
  return listPublishedReviews(limit);
}

export async function cachedArtistReviews(artistId: string, limit = 50) {
  "use cache";
  cacheTag("reviews");
  cacheLife("minutes");
  return listArtistPublishedReviews(artistId, limit);
}

export async function cachedReviewSummary() {
  "use cache";
  cacheTag("reviews");
  cacheLife("minutes");
  return reviewSummary();
}

export async function cachedHeroSlides() {
  "use cache";
  cacheTag("hero_slides");
  cacheLife("minutes");
  return listActiveHeroSlides();
}

export async function cachedFeatures() {
  "use cache";
  cacheTag("features", "catalog");
  cacheLife("minutes");
  return getFeatures();
}
