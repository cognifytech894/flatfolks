// Single source of truth for the searches FlatFolks builds landing pages for:
// which page types exist (URL segment → which listings → how the page talks
// about them), the gender variants, the other names places go by, and how
// many listings a new page type needs before Google may index it.
//
// Every page type exists for every city and every place in
// src/lib/seo/locations.ts, e.g. /greater-noida/noida-extension/gaur-city-2/girls-rooms.

import type { Listing } from "@/lib/database";

/**
 * Genuine listings a keyword-variant page (rooms-for-rent, single-room,
 * shared-room and the gender pages) needs before it's indexed and goes in a
 * sitemap. Below it the page still works for visitors, as noindex, follow.
 * The original page types (hubs, sharing-flat, flats-for-rent, flatmates)
 * keep the per-level minimums in src/lib/seo/listings.ts.
 */
export const MIN_LISTINGS_TO_INDEX = 3;

export type IntentSlug =
  | "sharing-flat" | "flats-for-rent" | "flatmates" | "room-partner"
  | "rooms-for-rent" | "single-room" | "shared-room" | "roommate"
  | "girls-rooms" | "boys-rooms" | "female-flatmates" | "male-flatmates";

export type Intent = {
  slug: IntentSlug;
  /** Heading form: "{label} in {place}", e.g. "Girls Rooms for Rent in Gaur City 2". */
  label: string;
  /** "core": the original three hub sections; "variant": a narrower page; "gender": a girls/boys page. */
  kind: "core" | "partner" | "variant" | "gender";
  /** How one and several of its listings are counted in copy: "1 room for rent", "4 rooms for rent". */
  noun: [one: string, many: string];
  /** Listings of people who need a place (rather than places on offer). */
  seeker: boolean;
  matches: (listing: Listing) => boolean;
  /**
   * Shows exactly the listings of another page type at the same place, so it
   * points its canonical there and never goes in a sitemap. `cityToo: false`
   * keeps a city's own page self-canonical (e.g. /noida/room-partner, which
   * already ranks).
   */
  canonicalTo?: { slug: IntentSlug; cityToo: boolean };
  /** One sentence on what the page lists, using the words people search with. */
  explain: (place: string) => string;
  /** For gender pages: whose listings they are. */
  gender?: "Female" | "Male";
};

const sharingWords = /\b(shar(e|ed|ing)|flatmates?|roommates?|room ?mates?|co-?living|rooms? (in|available))\b/i;

const isOffer = (listing: Listing) => listing.listingKind !== "flat-requirement";
const isSeeker = (listing: Listing) => listing.listingKind === "flat-requirement";
/** A room in a shared flat: rooms and PGs, or any flat whose post says it's shared. */
const isSharingOffer = (listing: Listing) => isOffer(listing) && (listing.propertyType === "Room" || listing.propertyType === "PG" || sharingWords.test(`${listing.title} ${listing.description || ""}`));
/** A room on its own, as the poster filed it: a room or PG post, or one that says private or shared room. */
const isRoomOffer = (listing: Listing) => isOffer(listing) && (listing.propertyType === "Room" || listing.propertyType === "PG" || Boolean(listing.roomType));

// Order matters twice: the first matching core intent is where a listing is
// filed in breadcrumbs, and when two pages at one place show exactly the same
// listings, only the earlier one in `allIntents` is indexed.
export const intents: Intent[] = [
  {
    slug: "sharing-flat", label: "Sharing Flat", kind: "core", noun: ["sharing flat", "sharing flats"], seeker: false,
    matches: isSharingOffer,
    explain: (place) => `Sharing flats are rooms in a flat you share with others in ${place}: private or shared rooms in 2 and 3 BHK flats, posted by the current tenants or the owner.`,
  },
  {
    slug: "flats-for-rent", label: "Flats for Rent", kind: "core", noun: ["flat for rent", "flats for rent"], seeker: false,
    matches: (listing) => isOffer(listing) && (listing.propertyType === "Flat" || listing.propertyType === "Apartment"),
    explain: (place) => `These are whole flats and apartments for rent in ${place}, posted directly by owners and outgoing tenants.`,
  },
  {
    slug: "flatmates", label: "Flatmates", kind: "core", noun: ["person looking for a flatmate", "people looking for a flatmate"], seeker: true,
    matches: isSeeker,
    explain: (place) => `These are people who want to move into ${place} and are looking for a flat to share or a flatmate to share with.`,
  },
];

// The same people as Flatmates, for searchers who say "room partner".
export const roomPartner: Intent = {
  slug: "room-partner", label: "Room Partner", kind: "partner", noun: ["person looking for a room partner", "people looking for a room partner"], seeker: true,
  matches: isSeeker,
  canonicalTo: { slug: "flatmates", cityToo: false },
  explain: (place) => `These are people looking for a room partner in ${place}: someone to share a room or a flat and split the rent with.`,
};

export const variantIntents: Intent[] = [
  {
    slug: "rooms-for-rent", label: "Rooms for Rent", kind: "variant", noun: ["room for rent", "rooms for rent"], seeker: false,
    matches: isRoomOffer,
    explain: (place) => `Rooms for rent in ${place} are single rooms, shared rooms and PG beds, each let on its own rather than as a whole flat.`,
  },
  {
    slug: "single-room", label: "Single Rooms", kind: "variant", noun: ["single room", "single rooms"], seeker: false,
    matches: (listing) => isOffer(listing) && listing.roomType === "private",
    explain: (place) => `Single rooms in ${place} are private rooms you don't share with anyone, in a flat whose kitchen and common areas you share.`,
  },
  {
    slug: "shared-room", label: "Shared Rooms", kind: "variant", noun: ["shared room", "shared rooms"], seeker: false,
    matches: (listing) => isOffer(listing) && listing.roomType === "shared",
    explain: (place) => `Shared rooms in ${place} are a bed in a room you share with one or more people, the lowest-cost way to live there.`,
  },
  {
    slug: "girls-rooms", label: "Girls Rooms for Rent", kind: "gender", gender: "Female", noun: ["room for girls", "rooms for girls"], seeker: false,
    matches: (listing) => (isRoomOffer(listing) || isSharingOffer(listing)) && listing.genderPreference === "Female",
    explain: (place) => `These rooms in ${place} are for girls only: the poster wants female flatmates or tenants, so ladies can look here for a room or a ladies' sharing flat.`,
  },
  {
    slug: "boys-rooms", label: "Boys Rooms for Rent", kind: "gender", gender: "Male", noun: ["room for boys", "rooms for boys"], seeker: false,
    matches: (listing) => (isRoomOffer(listing) || isSharingOffer(listing)) && listing.genderPreference === "Male",
    explain: (place) => `These rooms in ${place} are for boys only: the poster wants male flatmates or tenants, so gents can look here for a room or a boys' sharing flat.`,
  },
  {
    slug: "female-flatmates", label: "Female Flatmates", kind: "gender", gender: "Female", noun: ["post for a female flatmate", "posts for a female flatmate"], seeker: false,
    matches: (listing) => (isSeeker(listing) || isSharingOffer(listing)) && listing.genderPreference === "Female",
    explain: (place) => `These posts in ${place} want a female flatmate: girls and ladies with a room to share, and women looking for one.`,
  },
  {
    slug: "male-flatmates", label: "Male Flatmates", kind: "gender", gender: "Male", noun: ["post for a male flatmate", "posts for a male flatmate"], seeker: false,
    matches: (listing) => (isSeeker(listing) || isSharingOffer(listing)) && listing.genderPreference === "Male",
    explain: (place) => `These posts in ${place} want a male flatmate: boys and gents with a room to share, and men looking for one.`,
  },
  {
    slug: "roommate", label: "Roommates", kind: "variant", noun: ["person looking for a roommate", "people looking for a roommate"], seeker: true,
    matches: isSeeker,
    canonicalTo: { slug: "flatmates", cityToo: true },
    explain: (place) => `These are people looking for a roommate in ${place}, to share a room or a flat.`,
  },
];

/** Every page type, in the order that decides which of two identical pages is indexed. */
export const allIntents: Intent[] = [...intents, roomPartner, ...variantIntents];

export function getIntent(slug: string): Intent | undefined {
  return allIntents.find((intent) => intent.slug === slug);
}

/**
 * Other names a place goes by, keyed by its path. `alternateNames` go in the
 * page's Place JSON-LD; `about` is written once into the page intro, so the
 * names appear the way people say them.
 */
export const placeAliases: Record<string, { alternateNames: string[]; about: string }> = {
  "/greater-noida/noida-extension": {
    alternateNames: ["Greater Noida West", "Noida Extension", "Noida Extn", "Gr Noida West"],
    about: "Greater Noida West and Noida Extension are two names for the same area.",
  },
  "/greater-noida/noida-extension/gaur-city-1": {
    alternateNames: ["Gaur City 1, Sector 4, Greater Noida West", "Gaur City 1, Noida Extension", "Gaur City One"],
    about: "Gaur City 1 is in Sector 4 of Greater Noida West (Noida Extension), with towers along the 1st to 7th Avenues.",
  },
  "/greater-noida/noida-extension/gaur-city-2": {
    alternateNames: ["Gaur City 2, Sector 16C, Greater Noida West", "Gaur City 2, Noida Extension", "Gaur City 2, Ghaziabad 201009", "Gaur City Two"],
    about: "Gaur City 2 is in Sector 16C of Greater Noida West (Noida Extension), PIN 201009 under Ghaziabad district, with towers along the 10th to 16th Avenues.",
  },
  "/greater-noida/noida-extension/techzone-4": {
    alternateNames: ["Techzone 4, Greater Noida West", "Tech Zone 4", "Techzone IV"],
    about: "Techzone 4 is in Greater Noida West (Noida Extension).",
  },
  "/greater-noida/noida-extension/gaur-chowk": {
    alternateNames: ["Gaur Chowk, Greater Noida West", "Gaur City Chowk"],
    about: "Gaur Chowk is the crossing in Greater Noida West (Noida Extension) that the Gaur City societies are named around.",
  },
  "/greater-noida/noida-extension/sector-16c": {
    alternateNames: ["Sector 16C, Greater Noida West", "Sector 16C, Noida Extension", "Sec 16C"],
    about: "Sector 16C is in Greater Noida West (Noida Extension) and is home to Gaur City 2.",
  },
  "/greater-noida/noida-extension/supertech-ecovillage": {
    alternateNames: ["Supertech Eco Village", "Supertech Ecovillage, Greater Noida West", "Ecovillage 1", "Ecovillage 2", "Ecovillage 3"],
    about: "Supertech Ecovillage (Eco Village 1, 2 and 3) is a group of societies in Greater Noida West (Noida Extension).",
  },
  ...Object.fromEntries([18, 62, 63, 75, 76, 104, 134, 135, 137].map((n) => [`/noida/sector-${n}`, {
    alternateNames: [`Sector ${n}, Noida`, `Noida Sector ${n}`, `Sec ${n} Noida`],
    about: `Sector ${n} is in Noida, also written Sec ${n} or Noida Sector ${n}.`,
  }])),
  "/noida/sector-134": {
    alternateNames: ["Sector 134, Noida", "Noida Sector 134", "Sec 134 Noida", "Jaypee Wish Town"],
    about: "Sector 134 in Noida (Sec 134) includes Jaypee Wish Town societies such as Jaypee Klassic and Kosmos.",
  },
};

/** Words people use for each gender, in the order copy uses them. */
export const genderWords = {
  Female: { plural: "girls", synonyms: ["girls", "ladies", "female"] },
  Male: { plural: "boys", synonyms: ["boys", "gents", "male"] },
} as const;
