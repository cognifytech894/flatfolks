"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getSavedCity, rememberCity, sortByCity } from "@/lib/saved-city";
import { rupees } from "@/lib/budget";
import { OfferCard } from "@/components/listing/offer-card";
import type { OfferCardListing } from "@/lib/offer-card";
import { editBudgetEvent } from "@/components/search/search-filters";

/** Post-requirement link carrying only what the visitor typed in this search. */
function requirementHref(location?: string, budget?: number) {
  const query = new URLSearchParams({ intent: "flat" });
  if (location?.trim()) query.set("location", location.trim());
  if (budget) query.set("budget", String(budget));
  return `/property?${query}`;
}

/** keepOrder: the visitor picked a sort, so don't move their saved city's listings to the top. */
export function SearchResults({ listings, searchedLocation, budget, keepOrder }: { listings: OfferCardListing[]; searchedLocation?: string; budget?: number; keepOrder?: boolean }) {
  const [sorted, setSorted] = useState(listings);
  useEffect(() => { if (searchedLocation) rememberCity(searchedLocation); }, [searchedLocation]);
  useEffect(() => { setSorted(keepOrder ? listings : sortByCity(listings, getSavedCity())); }, [listings, keepOrder]);

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        {sorted.map((listing) => <OfferCard key={listing.id} listing={listing} newTab />)}
        {sorted.length === 0 && (budget ? (
          // No suggested amounts and nothing outside the budget: only the visitor's own number.
          <div className="rounded-3xl border border-dashed border-stone-300 bg-cream-50 p-10 text-center text-sm text-stone-600 md:col-span-2">
            <p className="text-base font-semibold text-stone-900">No rooms up to {rupees(budget)} right now.</p>
            <button type="button" onClick={() => window.dispatchEvent(new Event(editBudgetEvent))} className="mt-4 inline-flex min-h-11 items-center rounded-full border border-stone-300 bg-white px-5 py-2 font-semibold text-stone-800 hover:border-brand-300 hover:text-brand-700">Change budget</button>
            <p className="mt-6">Or post your requirement and owners can contact you.</p>
            <Link href={requirementHref(searchedLocation, budget)} className="mt-3 inline-flex min-h-11 items-center rounded-full bg-brand-600 px-5 py-2 font-semibold text-white hover:bg-brand-700">Post requirement</Link>
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-stone-300 bg-cream-50 p-10 text-center text-sm text-stone-600 md:col-span-2">
            No rooms match these filters yet. Try removing a filter or another location.
            <Link href="/search" className="mt-3 block font-semibold text-brand-600">Clear all filters</Link>
          </div>
        ))}
      </div>
    </>
  );
}
