import type { Listing } from "@/lib/database";
import { cities, childPlaces, resolvePlace, type City, type IntentSlug, type Place } from "@/lib/seo/locations";
import { ALWAYS_INDEXED, intents, MIN_LISTINGS_TO_INDEX, type Intent } from "@/seo/keywords";

export { siteUrl as baseUrl } from "@/lib/site-url";

export type { Intent } from "@/seo/keywords";
export { allIntents, ALWAYS_INDEXED, getIntent, intents, MIN_LISTINGS_TO_INDEX, roomPartner, variantIntents } from "@/seo/keywords";

/** Pages listing people who are looking for a place (rather than places on offer). */
export function isSeekerIntent(intent: Intent | undefined): boolean {
  return Boolean(intent?.seeker);
}

/** The intent a listing is filed under in breadcrumbs. */
export function primaryIntent(listing: Listing): Intent {
  return intents.find((intent) => intent.matches(listing)) || intents[1];
}

/** Visible on the site at all (drafts and posts under moderation aren't). */
export function isLive(listing: Listing): boolean {
  return !listing.status || listing.status === "published";
}

/**
 * Posted by a real member (the seeded demo listings have no owner) and live.
 * Stale posts are handled by removing them when their owner goes inactive
 * (src/lib/inactive-posts.ts). These are the only listings that count as
 * inventory for SEO.
 */
export function isGenuine(listing: Listing): boolean {
  return Boolean(listing.ownerId) && isLive(listing);
}

function slugify(text: string): string {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "");
}

/** The last 8 characters of the id, enough to keep two listings with the same title apart. */
export function listingIdSuffix(id: string): string {
  return id.slice(-8).toLowerCase();
}

export function listingSlug(listing: Pick<Listing, "id" | "title">): string {
  return `${slugify(listing.title) || "listing"}-${listingIdSuffix(listing.id)}`;
}

/** The trailing id suffix in a listing slug, or undefined if the segment isn't a listing slug. */
export function parseListingSlug(segment: string): string | undefined {
  return segment.match(/-([0-9a-f]{8})$/)?.[1];
}

// Matching an address against the place tree is the slow part of deciding
// which pages are indexable (the sitemaps check every page type at every
// place), and addresses repeat, so each is resolved once per process.
const placeCache = new Map<string, ReturnType<typeof resolvePlace>>();

export function placeOf(listing: Pick<Listing, "location">) {
  if (!placeCache.has(listing.location)) {
    if (placeCache.size > 5000) placeCache.clear();
    placeCache.set(listing.location, resolvePlace(listing.location));
  }
  return placeCache.get(listing.location);
}

export function placePath(city: City, trail: Place[] = [], intent?: IntentSlug): string {
  return [`/${city.slug}`, ...trail.map((place) => place.slug), ...(intent ? [intent] : [])].join("/");
}

/** Canonical path of a listing: under its city and place trail when it's in a target city. */
export function listingPath(listing: Pick<Listing, "id" | "title" | "location">): string {
  const place = placeOf(listing);
  if (!place) return `/property/${listing.id}`;
  return `${placePath(place.city, place.trail)}/${listingSlug(listing)}`;
}

export type Scope = { city?: City; trail?: Place[]; intent?: Intent };

export function inScope(listing: Listing, scope: Scope): boolean {
  if (!isLive(listing)) return false;
  if (scope.intent && !scope.intent.matches(listing)) return false;
  if (!scope.city) return true;
  const place = placeOf(listing);
  if (!place) return false;
  if (place.city.slug !== scope.city.slug) return false;
  return (scope.trail || []).every((item, index) => place.trail[index]?.slug === item.slug);
}

type PageLevel = "city" | "locality" | "society" | "avenue";

function levelOf(trail: Place[]): PageLevel {
  const place = trail[trail.length - 1];
  return !place ? "city" : place.kind === "avenue" ? "avenue" : place.kind === "society" ? "society" : "locality";
}

function genuineIds(listings: Listing[], scope: Scope): string[] {
  return listings.filter((listing) => isGenuine(listing) && inScope(listing, scope)).map((listing) => listing.id).sort();
}

/**
 * Whether a landing page exists at all (renders, rather than a 404):
 * - hubs (city, locality, society, avenue) and national pages always do;
 * - a city's sharing-flat, flats-for-rent and flatmates pages always do, so
 *   pages that already rank don't flicker in and out with inventory;
 * - every other page type needs at least one live listing;
 * - avenues have a hub only.
 * Links, footers and sitemaps only ever point at pages that exist.
 */
export function pageExists(listings: Listing[], scope: Scope): boolean {
  if (!scope.intent || !scope.city) return true;
  const trail = scope.trail || [];
  if (levelOf(trail) === "avenue") return false;
  if (!trail.length && scope.intent.kind === "core") return true;
  return listings.some((listing) => inScope(listing, scope));
}

/**
 * The one rule for indexing a listing-based page: it exists and has
 * MIN_LISTINGS_TO_INDEX genuine listings, unless it's one of the main
 * market's ALWAYS_INDEXED pages. National pages are always indexed.
 */
export function isScopeIndexable(listings: Listing[], scope: Scope): boolean {
  if (!scope.city) return true;
  if (!pageExists(listings, scope)) return false;
  if (ALWAYS_INDEXED.has(placePath(scope.city, scope.trail, scope.intent?.slug))) return true;
  return genuineIds(listings, scope).length >= MIN_LISTINGS_TO_INDEX;
}

/** Genuine listings on a page, the count its indexing is decided on. */
export function genuineCount(listings: Listing[], scope: Scope): number {
  return genuineIds(listings, scope).length;
}

/** Child places with their live-listing counts, places with listings first. */
export function childPlacesByListings(listings: Listing[], city: City, trail: Place[] = []): { place: Place; count: number }[] {
  return childPlaces(city, trail)
    .map((place) => ({ place, count: listings.filter((listing) => inScope(listing, { city, trail: [...trail, place] })).length }))
    .sort((a, b) => b.count - a.count);
}

/** Every place under every city, depth first, with its trail. */
export function allPlaceTrails(): { city: City; trail: Place[] }[] {
  const out: { city: City; trail: Place[] }[] = [];
  const visit = (city: City, trail: Place[]) => {
    for (const place of childPlaces(city, trail)) {
      out.push({ city, trail: [...trail, place] });
      visit(city, [...trail, place]);
    }
  };
  cities.forEach((city) => visit(city, []));
  return out;
}

export { cities };
