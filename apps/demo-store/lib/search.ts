import type { ProductSummary } from "./types";
import { normalizeTr } from "./utils";

/** Scores products by how many query tokens appear (prefix match) in title/brand/category/tags. */
export function searchProducts(index: ProductSummary[], query: string): ProductSummary[] {
  const tokens = normalizeTr(query).split(" ").filter((t) => t.length > 1);
  if (!tokens.length) return [];
  const scored = index.flatMap((p) => {
    const haystack = normalizeTr(`${p.title} ${p.brand} ${p.category_name} ${p.subcategory ?? ""} ${p.tags.join(" ")}`).split(" ");
    let score = 0;
    for (const token of tokens) {
      const stem = token.length > 5 ? token.slice(0, token.length - 2) : token;
      if (haystack.some((w) => w.startsWith(stem))) score += 1;
    }
    return score ? [{ p, score }] : [];
  });
  return scored.sort((a, b) => b.score - a.score || (a.p.sales_rank ?? 1e9) - (b.p.sales_rank ?? 1e9)).map((s) => s.p);
}

export interface SearchSuggestions {
  products: ProductSummary[];
  categories: { slug: string; name: string; count: number }[];
  total: number;
}

/** Type-ahead suggestions for the header search: best product matches plus the categories they fall in. */
export function suggestProducts(index: ProductSummary[], query: string, limit = 6): SearchSuggestions {
  const matches = searchProducts(index, query);
  const categories = new Map<string, { slug: string; name: string; count: number }>();
  for (const p of matches) {
    const entry = categories.get(p.category) ?? { slug: p.category, name: p.category_name, count: 0 };
    entry.count += 1;
    categories.set(p.category, entry);
  }
  return {
    products: matches.slice(0, limit),
    categories: [...categories.values()].sort((a, b) => b.count - a.count).slice(0, 3),
    total: matches.length,
  };
}
