import type { Listing } from "@/lib/database";
import { allIntents, genuineCount, isScopeIndexable, placePath, type Scope } from "@/lib/seo/listings";
import { childPlaces, placeLabel, type City, type Place } from "@/lib/seo/locations";

export type PopularLink = { label: string; href: string; count: number };

/**
 * Indexable intent and keyword pages at a place and the places below it
 * (two levels down), most genuine listings first. Feeds the "Popular
 * searches" block on city and locality hubs and the footer's per-city column,
 * so internal links only ever point at pages Google may index.
 */
export function popularSearches(listings: Listing[], city: City, trail: Place[] = [], cap = 8): PopularLink[] {
  const trails: Place[][] = [trail];
  for (const child of childPlaces(city, trail)) {
    trails.push([...trail, child]);
    for (const grandchild of child.children || []) trails.push([...trail, child, grandchild]);
  }
  const found: PopularLink[] = [];
  for (const placeTrail of trails) {
    for (const intent of allIntents) {
      const scope: Scope = { city, trail: placeTrail, intent };
      if (!isScopeIndexable(listings, scope)) continue;
      found.push({ label: `${intent.label} in ${placeLabel(city, placeTrail)}`, href: placePath(city, placeTrail, intent.slug), count: genuineCount(listings, scope) });
    }
  }
  return found.sort((a, b) => b.count - a.count || a.href.length - b.href.length).slice(0, cap);
}
