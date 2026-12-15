import type { Listing } from "@/lib/database";
import { listingPath } from "@/lib/seo/listings";
import { flatConfigurationLabel, roomTypeLabel, tenantPreferenceLabel } from "@/data/listing-attributes";
import { furnishingLabel } from "@/data/furnishing";
import { listingHeading, listingName } from "@/lib/seo/listing-page";

/** Only what the card shows — never contactPhone or ownerId, since this can cross into a client component. */
export type OfferCardListing = {
  id: string; href: string; title: string; alt: string; location: string; rent: number; image: string;
  propertyType: string; genderPreference?: string; offering?: string; badges: string[];
};

export function toOfferCard(listing: Listing): OfferCardListing {
  return {
    id: listing.id, href: listingPath(listing), title: listingHeading(listing), alt: listingName(listing), location: listing.location,
    rent: listing.rent, image: listing.image, propertyType: listing.propertyType, genderPreference: listing.genderPreference,
    offering: roomTypeLabel(listing.roomType),
    badges: [
      flatConfigurationLabel(listing.flatConfiguration),
      furnishingLabel(listing.furnishing),
      listing.tenantPreference ? `For ${tenantPreferenceLabel(listing.tenantPreference)?.toLowerCase()}` : undefined,
    ].filter((badge): badge is string => Boolean(badge)),
  };
}
