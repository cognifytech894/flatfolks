import Link from "next/link";
import { MapPin, UserRound } from "lucide-react";
import type { Listing } from "@/lib/database";
import { listingPath } from "@/lib/seo/listings";
import { propertyTypeLabel, requirementWantLabel } from "@/data/listing-attributes";
import { perMonth } from "@/lib/budget";
import { listingHeading } from "@/lib/seo/listing-page";
import { OfferCard } from "@/components/listing/offer-card";
import { toOfferCard } from "@/lib/offer-card";

// Server-rendered so search engines see every card in the page HTML. Only
// display fields are read here — never contactPhone.
export function ListingCard({ listing, preload = false }: { listing: Listing; preload?: boolean }) {
  const href = listingPath(listing);
  if (listing.listingKind === "flat-requirement") {
    const name = listing.ownerName || "FlatFolks member";
    return (
      <article className="relative flex h-full flex-col rounded-[1.5rem] border border-stone-200 bg-white p-5 shadow-sm transition hover:shadow-md">
        <div className="flex gap-4">
          <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-stone-100 text-stone-500">
            {listing.ownerPhoto ? <img src={listing.ownerPhoto} alt={name} className="h-full w-full object-cover" /> : <UserRound className="h-7 w-7" />}
          </div>
          <div className="min-w-0 self-center">
            <h3 className="truncate font-semibold text-stone-900"><Link href={href} className="after:absolute after:inset-0">{listingHeading(listing)}</Link></h3>
            <p className="mt-1 flex items-center gap-1 truncate text-sm text-stone-500"><MapPin className="h-3.5 w-3.5 shrink-0" />{listing.location}</p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-y-3 rounded-2xl bg-cream-50 p-3 text-center">
          <div className="border-r border-stone-200"><dt className="text-xs text-stone-500">Flatmate</dt><dd className="text-sm font-semibold text-stone-900">{listing.genderPreference || "Any"}</dd></div>
          <div><dt className="text-xs text-stone-500">Max budget</dt><dd className="text-sm font-semibold text-stone-900">{perMonth(listing.rent)}</dd></div>
          <div className="border-r border-stone-200"><dt className="text-xs text-stone-500">Property type</dt><dd className="text-sm font-semibold text-stone-900">{propertyTypeLabel(listing.propertyType)}</dd></div>
          <div><dt className="text-xs text-stone-500">Looking for</dt><dd className="text-sm font-semibold text-stone-900">{requirementWantLabel(listing)}</dd></div>
        </dl>
      </article>
    );
  }
  return <OfferCard listing={toOfferCard(listing)} heading="h3" preload={preload} />;
}
