import Image from "next/image";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { perMonth } from "@/lib/budget";
import { propertyTypeLabel } from "@/data/listing-attributes";
import type { OfferCardListing } from "@/lib/offer-card";

/** Who the room is for: "Male", "Female", "Family", or "Anyone" when the poster has no preference. */
function lookingFor(gender?: string) {
  return gender && gender !== "Any" ? gender : "Anyone";
}

/** The room/flat card used on /search and on every city, place and keyword page, so a listing looks the same wherever it's found. */
// preload: the page's first card photo is usually its largest image on a phone (the LCP),
// so it's announced in <head> instead of lazy-loading after the whole page has arrived.
export function OfferCard({ listing, heading: Heading = "h2", newTab = false, preload = false }: { listing: OfferCardListing; heading?: "h2" | "h3"; newTab?: boolean; preload?: boolean }) {
  const tab = newTab ? { target: "_blank", rel: "noopener" } : {};
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-[1.5rem] border border-stone-200 bg-white shadow-sm">
      <div className="relative h-40 w-full shrink-0">
        {listing.image
          ? <Image src={listing.image} alt={listing.alt} fill preload={preload} className="object-cover" sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 480px" />
          : <div className="grid h-full w-full place-items-center bg-stone-100 text-sm font-medium text-stone-600">No photos</div>}
      </div>
      {/* Every line is one line high (long text truncates, badges stay on one row), so all cards are the same size. */}
      <div className="flex flex-1 flex-col p-4">
        <Heading title={listing.title} className="min-w-0 truncate text-lg font-semibold text-stone-900"><Link href={listing.href} {...tab} className="hover:text-brand-700">{listing.title}</Link></Heading>
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(listing.location)}`} target="_blank" rel="noopener noreferrer" title={`${listing.location} — open in Google Maps`} className="mt-1 flex min-w-0 items-center gap-1 self-start text-sm text-stone-600 hover:text-brand-600"><MapPin className="h-4 w-4 shrink-0 text-stone-400" aria-hidden /><span className="min-w-0 truncate">{listing.location}</span></a>
        <dl className="mt-3 grid grid-cols-3 gap-3 rounded-xl bg-cream-50 px-3 py-2.5">
          <div className="min-w-0"><dt className="text-xs text-stone-500">Looking for</dt><dd className="truncate text-sm font-semibold text-stone-900">{lookingFor(listing.genderPreference)}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-stone-500">Rent</dt><dd className="truncate text-sm font-semibold text-brand-600">{perMonth(listing.rent)}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-stone-500">Offering</dt><dd className="truncate text-sm font-semibold text-stone-900">{listing.offering || "Not specified"}</dd></div>
        </dl>
        <div className="mt-3 flex items-center gap-3">
          {/* Badges wrap onto a hidden second row, so one that doesn't fit is left out rather than cut in half. */}
          <div className="flex h-6 min-w-0 flex-1 flex-wrap gap-1.5 overflow-hidden">
            <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-600">{propertyTypeLabel(listing.propertyType)}</span>
            {listing.badges.map((badge) => <span key={badge} className="shrink-0 rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">{badge}</span>)}
          </div>
          <Link href={listing.href} {...tab} aria-label={`View details: ${listing.title}`} className="shrink-0 py-1 text-sm font-semibold text-brand-600 hover:underline">View details</Link>
        </div>
      </div>
    </article>
  );
}
