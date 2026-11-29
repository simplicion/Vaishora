/**
 * Normalize handles or links to valid full URLs for social media platforms.
 */
export function normalizeSocialUrl(
  platform: "instagram" | "facebook" | "youtube",
  val?: string | null
): string | null {
  if (!val) return null;
  const s = val.trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;

  const clean = s.replace(/^@/, "");
  if (platform === "instagram") return `https://instagram.com/${clean}`;
  if (platform === "facebook") return `https://facebook.com/${clean}`;
  if (platform === "youtube") {
    return clean.startsWith("@") ? `https://youtube.com/${clean}` : `https://youtube.com/@${clean}`;
  }
  return `https://${s}`;
}
