// GA4 events. gtag() is defined by the inline snippet in app/layout.tsx before
// any page code runs, and queues events until gtag.js loads at idle time, so an
// event sent early is not lost.
//
// Never send personal data: no phone numbers, emails, names or free text.
// Listing ids are random UUIDs and are fine.

declare global {
  interface Window { gtag?: (...args: unknown[]) => void }
}

export type ListingEventParams = {
  listing_id: string;
  /** "room" for a flat or room on offer, "requirement" for someone looking for a flat. */
  listing_kind: "room" | "requirement";
  /** The city's URL slug (noida, greater-noida…), or "other" when the listing has no place URL. */
  city: string;
};

type Events = {
  listing_view: ListingEventParams;
  contact_reveal: ListingEventParams;
  contact_login_required: ListingEventParams;
  whatsapp_click: ListingEventParams;
  call_click: ListingEventParams;
  listing_submit: { listing_kind: "room" | "requirement"; photo_count: number };
  sign_up: { method: "email" };
  login: { method: "email" };
};

export function track<Name extends keyof Events>(name: Name, params: Events[Name]): void {
  if (typeof window === "undefined") return;
  try {
    window.gtag?.("event", name, params);
  } catch {
    // Analytics must never break the page.
  }
}

/** Event details for a listing, from its kind and canonical path (/noida/sector-62/…). */
export function listingEventParams(id: string, listingKind: string | undefined, path: string): ListingEventParams {
  const first = path.split("/").filter(Boolean)[0];
  return {
    listing_id: id,
    listing_kind: listingKind === "flat-requirement" ? "requirement" : "room",
    city: first && first !== "property" ? first : "other",
  };
}
