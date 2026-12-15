import type { Metadata } from "next";
import type { Crumb } from "@/components/seo/breadcrumbs";
import type { Listing } from "@/lib/database";
import { allIntents, baseUrl, inScope, pageExists, isGenuine, isLive, listingPath, placeOf, placePath, primaryIntent } from "@/lib/seo/listings";
import { placeLabel } from "@/lib/seo/locations";
import { isUnindexedCity } from "@/data/priority-locations";
import { flatConfigurationLabel, listingAmenities, tenantPreferenceLabel } from "@/data/listing-attributes";
import { furnishingLabel } from "@/data/furnishing";
import { rupees } from "@/lib/budget";

/**
 * Indexed only if it's a genuine, live listing filed under one of the cities
 * FlatFolks covers, so it has a /{city}/.../{slug} URL. One whose address
 * names no city ("Sector 134") stays at /property/{id}, noindex and out of the
 * sitemap, until the address is fixed.
 */
export function isListingIndexable(listing: Listing) {
  return isGenuine(listing) && !isUnindexedCity(listing.location) && Boolean(placeOf(listing));
}

/** Short place name for titles, e.g. "Gaur City 2, Greater Noida West" rather than the full street address; `short` drops the wider area ("Gaur City 2"). */
export function listingPlaceName(listing: Listing, { short = false } = {}) {
  const place = placeOf(listing);
  if (!place) return listing.location;
  if (!place.trail.length) {
    // Sectors without a page of their own still name the sector: "Sector 73, Noida".
    const sector = listing.location.match(/\bsec(?:tor)?[-\s]*(\d+[a-z]?)\b/i);
    return sector ? `Sector ${sector[1].toUpperCase()}, ${place.city.name}` : place.city.name;
  }
  const label = placeLabel(place.city, place.trail);
  const area = place.trail.find((item) => item.areaName);
  return area && !short && area !== place.trail[place.trail.length - 1] ? `${label}, ${area.areaName}` : label;
}

/** What's on offer (or wanted), from the structured fields: "2 BHK Sharing Flat", "Private Room", "PG". */
function listingKindName(listing: Listing) {
  const size = flatConfigurationLabel(listing.flatConfiguration);
  if (listing.listingKind === "flat-requirement") return size ? `${size} Flat` : listing.propertyType === "Apartment" ? "Flat" : listing.propertyType;
  if (listing.propertyType === "PG") return "PG";
  if (listing.propertyType === "Room") return listing.roomType === "shared" ? "Shared Room" : listing.roomType === "private" ? "Private Room" : "Room";
  const flat = primaryIntent(listing).slug === "sharing-flat" ? "Sharing Flat" : "Flat for Rent";
  return size ? `${size} ${flat}` : flat;
}

/**
 * The listing's name, built from its fields rather than the poster's own title
 * (which can be as bare as "2bhk"): "2 BHK Sharing Flat in Sector 73, Noida".
 */
export function listingName(listing: Listing, { short = false } = {}) {
  const place = listingPlaceName(listing, { short });
  const kind = listingKindName(listing);
  return listing.listingKind === "flat-requirement" ? `Looking for a ${kind} in ${place}` : `${kind} in ${place}`;
}

// What the post form saves when the poster leaves the title empty (src/app/property/page.tsx).
const placeholderTitles = new Set(["looking for a flat", "flat available for a flatmate"]);

/** What every photo of the listing shows, for alt text: "Private Room in Gaur City 2, Greater Noida West". */
export function listingPhotoLabel(listing: Listing) {
  return `${listingKindName(listing)} in ${listingPlaceName(listing)}`;
}

/** The poster's own title, unless it's empty or one of the form's placeholders. */
function ownTitle(listing: Listing) {
  const own = listing.title?.trim() ?? "";
  return own && !placeholderTitles.has(own.toLowerCase()) ? own : undefined;
}

/**
 * The card heading in lists: the title the poster wrote, or the built name
 * (listingName) when they left it empty.
 */
export function listingHeading(listing: Listing) {
  return ownTitle(listing) || listingName(listing);
}

/**
 * The built description of a listing, from its fields:
 * "2 BHK Sharing Flat in Sector 73, Noida – for Female Flatmates".
 */
export function listingDescriptor(listing: Listing) {
  const name = listingName(listing);
  if (listing.listingKind === "flat-requirement") return name;
  const wholeFlat = primaryIntent(listing).slug === "flats-for-rent";
  if (listing.genderPreference === "Family") return `${name} – for Families`;
  if (listing.genderPreference === "Male" || listing.genderPreference === "Female") return `${name} – for ${listing.genderPreference} ${wholeFlat ? "Tenants" : "Flatmates"}`;
  return name;
}

/** The <h1> on the listing's own page: the title the poster wrote, or the built description when they left it empty. */
export function listingH1(listing: Listing) {
  return ownTitle(listing) || listingDescriptor(listing);
}

/** The built description, shown under a poster's own title so the page still names the kind of place and where it is. */
export function listingSubheading(listing: Listing) {
  const own = ownTitle(listing);
  const built = listingDescriptor(listing);
  return own && own.toLowerCase() !== built.toLowerCase() ? built : undefined;
}

/**
 * "2 BHK Sharing Flat in Sector 73, Noida – ₹4,000/month | Female Flatmate",
 * at most 60 characters: the first of these that fits, from the full form
 * down to the name alone, dropping the gender suffix, then the wider area
 * ("Greater Noida West"), then the price.
 */
export function listingTitle(listing: Listing) {
  const isRequirement = listing.listingKind === "flat-requirement";
  const price = `${isRequirement ? "Budget " : ""}${rupees(listing.rent)}/month`;
  const gender = listing.genderPreference === "Male" || listing.genderPreference === "Female" ? listing.genderPreference : undefined;
  const wholeFlat = !isRequirement && primaryIntent(listing).slug === "flats-for-rent";
  const suffix = listing.genderPreference === "Family" ? "Family" : gender ? `${gender} ${wholeFlat ? "Tenants" : "Flatmate"}` : undefined;
  const name = listingName(listing);
  const shortName = listingName(listing, { short: true });
  const candidates = [
    suffix ? `${name} – ${price} | ${suffix}` : undefined,
    `${name} – ${price}`,
    `${shortName} – ${price}`,
    name,
    shortName,
  ].filter(Boolean) as string[];
  return candidates.find((candidate) => candidate.length <= 60) || shortName;
}

/** A plain meta description from the fields, whole phrases only, at most 155 characters. */
export function listingDescription(listing: Listing) {
  const isRequirement = listing.listingKind === "flat-requirement";
  const kind = listingKindName(listing);
  const place = listingPlaceName(listing);
  const furnishing = furnishingLabel(listing.furnishing);
  const gender = listing.genderPreference === "Male" || listing.genderPreference === "Female" ? listing.genderPreference.toLowerCase() : undefined;
  const from = listing.availableFrom && new Date(listing.availableFrom) > new Date()
    ? new Date(listing.availableFrom).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
    : undefined;
  const amenities = listingAmenities.filter((amenity) => listing.tags.includes(amenity.value)).slice(0, 3).map((amenity) => amenity.label);

  const parts = isRequirement
    ? [
      `${listingName(listing)}, budget up to ${rupees(listing.rent)}/month.`,
      gender ? `Prefers a ${gender} flatmate.` : undefined,
      furnishing ? `${furnishing} preferred.` : undefined,
      from ? `Needs it from ${from}.` : undefined,
      "Contact them directly on FlatFolks.",
    ]
    : [
      `${kind} in ${place} for ${rupees(listing.rent)}/month.`,
      furnishing ? `${furnishing}.` : undefined,
      gender ? `For ${gender} flatmates.`
        : listing.genderPreference === "Family" ? "For families."
        : listing.tenantPreference ? `For ${tenantPreferenceLabel(listing.tenantPreference)?.toLowerCase()}.` : undefined,
      from ? `Available from ${from}.` : undefined,
      amenities.length ? `${amenities.join(", ")}.` : undefined,
      "Contact the owner directly on FlatFolks.",
    ];
  // Add whole sentences while they fit, so the description never stops mid-word.
  let description = "";
  for (const part of parts) {
    if (!part) continue;
    const next = description ? `${description} ${part}` : part;
    if (next.length <= 155) description = next;
  }
  return description;
}

export function listingMetadata(listing: Listing): Metadata {
  // Removed (or draft) posts keep their URL but say nothing about the post.
  if (!isLive(listing)) return { title: "This post is no longer available", robots: { index: false, follow: true } };
  const isRequirement = listing.listingKind === "flat-requirement";
  const description = listingDescription(listing);
  const title = listingTitle(listing);
  // A requirement's only photo is its poster's profile picture, which isn't public, so it gets no share image.
  const shareImage = isRequirement ? undefined : listing.image || undefined;
  const url = `${baseUrl}${listingPath(listing)}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: isListingIndexable(listing) ? undefined : { index: false, follow: true },
    openGraph: { title, description, images: shareImage ? [shareImage] : undefined, type: "website", url },
    twitter: { card: "summary_large_image", title, description, images: shareImage ? [shareImage] : undefined },
  };
}

/** Breadcrumbs, links back up the hierarchy and similar listings for a listing page. */
export function listingContext(listing: Listing, all: Listing[]) {
  const place = placeOf(listing);
  const intent = primaryIntent(listing);
  const path = listingPath(listing);
  const crumbs: Crumb[] = [{ name: "Home", href: "/" }];

  if (place) {
    const { city, trail } = place;
    crumbs.push({ name: city.name, href: placePath(city) });
    trail.forEach((item, index) => crumbs.push({ name: index === 0 && item.areaName ? item.areaName : item.name, href: placePath(city, trail.slice(0, index + 1)) }));
    // Avenues have no intent pages, so an avenue listing's trail ends at the avenue.
    if (pageExists(all, { city, trail, intent })) crumbs.push({ name: intent.label, href: placePath(city, trail, intent.slug) });
  } else {
    crumbs.push({ name: intent.label, href: `/${intent.slug}` });
  }
  crumbs.push({ name: listingName(listing), href: path });

  // Same deepest place and intent first, then widen to the city, then anything with the same intent.
  const others = all.filter((other) => other.id !== listing.id && inScope(other, {}));
  const scopes = place ? [...Array(place.trail.length + 1).keys()].reverse().map((depth) => ({ city: place.city, trail: place.trail.slice(0, depth), intent })) : [];
  const related: Listing[] = [];
  for (const scope of [...scopes, { intent }]) {
    for (const other of others) if (related.length < 6 && !related.includes(other) && inScope(other, scope)) related.push(other);
  }

  // "Sharing Flat in Gaur City 2", "Girls Rooms for Rent in Gaur City 2"…: the
  // page types this listing appears on, at its own place and the one above.
  const links: [string, string][] = [];
  if (place) {
    for (let depth = place.trail.length; depth >= Math.max(0, place.trail.length - 1); depth--) {
      const trail = place.trail.slice(0, depth);
      for (const item of allIntents) {
        const scope = { city: place.city, trail, intent: item };
        if (!item.matches(listing) || !pageExists(all, scope)) continue;
        links.push([`${item.label} in ${placeLabel(place.city, trail)}`, placePath(place.city, trail, item.slug)]);
      }
    }
  }

  return { path, url: `${baseUrl}${path}`, crumbs, related, links: links.slice(0, 8) };
}
