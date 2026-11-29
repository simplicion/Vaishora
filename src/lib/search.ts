/**
 * Lightweight, zero-dependency smart fuzzy search & ranking for designs and artists.
 * Handles multi-word queries, typos, token combinations, and weighted field matches.
 */

// Simple Levenshtein distance for typo tolerance
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i;
    for (let j = 1; j <= b.length; j++) {
      const val =
        a[i - 1] === b[j - 1]
          ? row[j - 1]
          : Math.min(row[j - 1], prev, row[j]) + 1;
      row[j - 1] = prev;
      prev = val;
    }
    row[b.length] = prev;
  }
  return row[b.length];
}

/** Check if token fuzzy matches any word in the text */
function tokenMatches(token: string, words: string[]): { match: boolean; score: number } {
  const t = token.toLowerCase();
  let bestScore = 0;

  for (const word of words) {
    const w = word.toLowerCase();
    if (w === t) return { match: true, score: 100 };
    if (w.startsWith(t)) {
      bestScore = Math.max(bestScore, 85);
      continue;
    }
    if (w.includes(t)) {
      bestScore = Math.max(bestScore, 70);
      continue;
    }
    // Typo tolerance for tokens of 4+ characters
    if (t.length >= 4) {
      const maxDist = t.length <= 5 ? 1 : 2;
      const dist = editDistance(t, w.slice(0, t.length + 1));
      if (dist <= maxDist) {
        bestScore = Math.max(bestScore, 60 - dist * 10);
      }
    }
  }

  return { match: bestScore > 0, score: bestScore };
}

export interface SearchField<T> {
  get: (item: T) => string | string[] | null | undefined;
  weight: number;
}

/**
 * Smart searches an array of items across multiple fields with weights.
 * Returns items matching ALL query tokens (AND logic across words, OR within fields).
 */
export function smartSearch<T>(
  items: T[],
  query: string,
  fields: SearchField<T>[]
): T[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return items;

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return items;

  const scored: Array<{ item: T; score: number }> = [];

  for (const item of items) {
    let itemScore = 0;
    let allTokensMatched = true;

    // Build words list per field
    const fieldWords: Array<{ words: string[]; weight: number }> = [];
    for (const f of fields) {
      const val = f.get(item);
      if (!val) continue;
      const texts = Array.isArray(val) ? val : [val];
      const words = texts
        .join(" ")
        .toLowerCase()
        .split(/[^a-z0-9]+/i)
        .filter(Boolean);
      fieldWords.push({ words, weight: f.weight });
    }

    // Every token in query must match somewhere in the item's fields
    for (const token of tokens) {
      let tokenMaxScore = 0;
      for (const fw of fieldWords) {
        const { match, score } = tokenMatches(token, fw.words);
        if (match) {
          tokenMaxScore = Math.max(tokenMaxScore, score * fw.weight);
        }
      }

      if (tokenMaxScore === 0) {
        allTokensMatched = false;
        break;
      }
      itemScore += tokenMaxScore;
    }

    if (allTokensMatched) {
      scored.push({ item, score: itemScore });
    }
  }

  // Sort descending by score
  return scored.sort((a, b) => b.score - a.score).map((s) => s.item);
}
