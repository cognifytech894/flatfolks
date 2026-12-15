import type { Metadata } from "next";
import { getSessionUserId } from "@/lib/current-user";
import { notFound, permanentRedirect } from "next/navigation";
import { ListingDetail } from "@/components/listing/listing-detail";
import { ListingUnavailable } from "@/components/listing/listing-unavailable";
import { LandingPage, landingMetadata, pickFilters } from "@/components/seo/landing-page";
import { getListingByIdSuffix, getListings, recordListingView, type Listing } from "@/lib/database";
import { shouldCountView } from "@/lib/listing-views";
import { getIntent, listingPath, pageExists, parseListingSlug, type Scope } from "@/lib/seo/listings";
import { listingContext, listingMetadata } from "@/lib/seo/listing-page";
import { getCity, walkPlaces } from "@/lib/seo/locations";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ city: string; path: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

type Resolved = { kind: "landing"; scope: Scope } | { kind: "listing"; listing: Listing; requestedPath: string };

// One route for every depth of the place tree:
//   /{city}/{place...}                 place hub
//   /{city}/{place...}/{intent}        intent or keyword page (or /{city}/{intent}), e.g. .../girls-rooms
//   /{city}/{place...}/{listing-slug}  listing (slug ends in the id's last 8 chars)
async function resolve(params: Props["params"]): Promise<Resolved | undefined> {
  const { city: citySlug, path } = await params;
  const city = getCity(citySlug);
  if (!city) return undefined;
  const trail = walkPlaces(city, path);
  const rest = path.slice(trail.length);
  if (rest.length === 0) return { kind: "landing", scope: { city, trail } };
  if (rest.length > 1) return undefined;
  // Page types (src/seo/keywords.ts) exist where pageExists says: an empty
  // keyword or place-level intent page, or any avenue page type, is a 404.
  const intent = getIntent(rest[0]);
  if (intent) {
    const scope = { city, trail, intent };
    return pageExists(await getListings().catch(() => []), scope) ? { kind: "landing", scope } : undefined;
  }
  const suffix = parseListingSlug(rest[0]);
  const listing = suffix ? await getListingByIdSuffix(suffix) : undefined;
  return listing ? { kind: "listing", listing, requestedPath: `/${citySlug}/${path.join("/")}` } : undefined;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const resolved = await resolve(params);
  if (!resolved) return { title: "Page not found" };
  if (resolved.kind === "listing") return listingMetadata(resolved.listing);
  return landingMetadata(resolved.scope, await getListings().catch(() => []), pickFilters(await searchParams));
}

export default async function PlacePage({ params, searchParams }: Props) {
  const resolved = await resolve(params);
  if (!resolved) notFound();
  const listings = await getListings().catch(() => []);
  if (resolved.kind === "landing") return <LandingPage scope={resolved.scope} listings={listings} filters={pickFilters(await searchParams)} />;

  // A changed title or location moves a listing's URL; old URLs 308 to the current one.
  const canonical = listingPath(resolved.listing);
  if (canonical !== resolved.requestedPath) permanentRedirect(canonical);
  // A removed post keeps its URL (it may be restored) but shows none of its details.
  if (resolved.listing.status !== "published") return <ListingUnavailable {...listingContext(resolved.listing, listings)} />;
  const viewerId = await getSessionUserId();
  const listing = (await recordListingView(resolved.listing.id, await shouldCountView(resolved.listing.ownerId, viewerId))) || resolved.listing;
  const isLoggedIn = Boolean(viewerId);
  return <ListingDetail listing={listing} isLoggedIn={isLoggedIn} {...listingContext(listing, listings)} />;
}
