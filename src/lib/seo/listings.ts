import type { Listing } from "@/lib/database";
import { cities, childPlaces, resolvePlace, type City, type IntentSlug, type Place } from "@/lib/seo/locations";
import { allIntents, intents, MIN_LISTINGS_TO_INDEX, type Intent } from "@/seo/keywords";

export { siteUrl as baseUrl } from "@/lib/site-url";

export type { Intent } from "@/seo/keywords";
export { allIntents, getIntent, intents, roomPartner, variantIntents } from "@/seo/keywords";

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

/**
 * Genuine listings a page needs before it's indexed, by level and page type.
 * Hubs carry written copy plus every intent, so they need less of their own;
 * avenues are subdivisions of a society, so they need more before they say
 * anything the society page doesn't.
 */
const indexMinimum: Record<PageLevel, { hub: number; intent: number }> = {
  city: { hub: 1, intent: 1 },
  locality: { hub: 2, intent: 2 },
  society: { hub: 2, intent: 2 },
  avenue: { hub: 3, intent: 3 },
};

/** An intent page with this many listings is worth its own result even if its hub shows the same ones. */
const standaloneIntentMinimum = 4;

function levelOf(trail: Place[]): PageLevel {
  const place = trail[trail.length - 1];
  return !place ? "city" : place.kind === "avenue" ? "avenue" : place.kind === "society" ? "society" : "locality";
}

function genuineIds(listings: Listing[], scope: Scope): string[] {
  return listings.filter((listing) => isGenuine(listing) && inScope(listing, scope)).map((listing) => listing.id).sort();
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((id, index) => id === b[index]);

/**
 * Whether a landing page has enough real, non-duplicate content to be worth
 * indexing (see indexMinimum). On top of the minimum, a place's intent page
 * whose listings are exactly its hub's isn't indexed until it has
 * standaloneIntentMinimum of them, and an avenue whose listings are exactly
 * its society's isn't indexed at all, since the parent page already covers them.
 */
export function isScopeIndexable(listings: Listing[], scope: Scope): boolean {
  const trail = scope.trail || [];
  const level = levelOf(trail);
  if (canonicalScope(scope) !== scope) return false;
  if (scope.intent && (scope.intent.kind === "variant" || scope.intent.kind === "gender")) return isVariantIndexable(listings, scope);
  if (!scope.intent && (trail.length ? trail[trail.length - 1].alwaysIndex : scope.city?.alwaysIndex)) return true;
  // A target city's own intent pages (/noida/flatmates) already rank; an empty spell mustn't drop them from the index.
  if (scope.intent && !trail.length && scope.city?.alwaysIndex) return true;
  const ids = genuineIds(listings, scope);
  if (ids.length < indexMinimum[level][scope.intent ? "intent" : "hub"]) return false;
  if (scope.intent && level !== "city" && ids.length < standaloneIntentMinimum && sameSet(ids, genuineIds(listings, { ...scope, intent: undefined }))) return false;
  if (level === "avenue" && sameSet(ids, genuineIds(listings, { ...scope, trail: trail.slice(0, -1) }))) return false;
  return true;
}

/**
 * The page a scope's canonical points to: itself, or for a page type that
 * shows exactly another's listings (roommate → flatmates), that page.
 */
export function canonicalScope(scope: Scope): Scope {
  const target = scope.intent?.canonicalTo;
  if (!target || !scope.city || (!target.cityToo && !scope.trail?.length)) return scope;
  return { ...scope, intent: allIntents.find((intent) => intent.slug === target.slug) };
}

/**
 * A keyword-variant page (rooms-for-rent, single-room, a gender page) is
 * indexed with MIN_LISTINGS_TO_INDEX genuine listings, unless an indexable
 * page that comes before it at the same place (its hub, or an earlier page
 * type in allIntents) already shows exactly the same listings, or it's an
 * avenue page that only repeats its society's.
 */
function isVariantIndexable(listings: Listing[], scope: Scope): boolean {
  const ids = genuineIds(listings, scope);
  if (ids.length < MIN_LISTINGS_TO_INDEX) return false;
  const trail = scope.trail || [];
  if (scope.city && trail.length && ids.length < standaloneIntentMinimum && sameSet(ids, genuineIds(listings, { ...scope, intent: undefined }))) return false;
  for (const other of allIntents) {
    if (other === scope.intent) break;
    const earlier = { ...scope, intent: other };
    if (canonicalScope(earlier) !== earlier) continue;
    if (sameSet(ids, genuineIds(listings, earlier)) && isScopeIndexable(listings, earlier)) return false;
  }
  if (levelOf(trail) === "avenue" && sameSet(ids, genuineIds(listings, { ...scope, trail: trail.slice(0, -1) }))) return false;
  return true;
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
