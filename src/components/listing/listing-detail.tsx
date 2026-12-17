import Link from "next/link";
import { withoutOwnerDetails } from "@/lib/visitor";
import { Armchair, Bath, Bed, CalendarDays, Clock, Home as HomeIcon, Lock, MapPin, ShieldAlert, TrainFront, UserRound, UsersRound, Wallet } from "lucide-react";
import { ContactReveal } from "@/components/listing/contact-reveal";
import { TrackListingView } from "@/components/analytics/track-listing-view";
import { TrackedLoginLink } from "@/components/analytics/tracked-login-link";
import { listingEventParams } from "@/lib/analytics";
import { SaveListingButton } from "@/components/listing/save-listing-button";
import { PhotoCarousel } from "@/components/listing/photo-carousel";
import { Breadcrumbs, breadcrumbJsonLd, type Crumb } from "@/components/seo/breadcrumbs";
import { ListingCard } from "@/components/seo/listing-card";
import type { Listing } from "@/lib/database";
import { safeJsonLd } from "@/lib/json-ld";
import { lifestylePreferences } from "@/data/preferences";
import { furnishingLabel } from "@/data/furnishing";
import { propertyTypeLabel, requirementWantLabel } from "@/data/listing-attributes";
import { perMonth } from "@/lib/budget";
import { listingH1, listingName, listingPhotoLabel, listingSubheading } from "@/lib/seo/listing-page";

function formatDate(value?: string) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

const safetyTips = [
  "Visit the flat and meet the people you'll live with before paying anything.",
  "Never pay a deposit or token amount to someone you haven't met, or for a flat you haven't seen.",
  "Get the rent, deposit and notice period in writing, even if it's a shared note.",
  "Don't share OTPs, bank PINs or copies of documents until you're ready to sign an agreement.",
];

export type ListingDetailProps = {
  listing: Listing;
  isLoggedIn: boolean;
  url: string;
  crumbs: Crumb[];
  /** Similar live listings. */
  related: Listing[];
  /** The place pages this listing appears on: "Sharing Flat in Gaur City 2", "Girls Rooms for Rent in Gaur City 2". */
  links?: [label: string, href: string][];
};

export function ListingDetail({ listing: original, isLoggedIn, url, crumbs, related: relatedPosts, links = [] }: ListingDetailProps) {
  // Signed-out visitors see the place and its details, never the poster's
  // name, photo, gender or phone (see src/lib/visitor.ts).
  const listing = isLoggedIn ? original : withoutOwnerDetails(original);
  const related = isLoggedIn ? relatedPosts : relatedPosts.map(withoutOwnerDetails);
  const ownerName = listing.ownerName || "FlatFolks member";
  const isRequirement = listing.listingKind === "flat-requirement";
  // A flat-requirement listing has no real property photos (it's a person's
  // need, not a place), so show their own profile photo or no hero photo at all.
  const photos = listing.images?.length
    ? listing.images
    : isRequirement
      ? (listing.ownerPhoto ? [listing.ownerPhoto] : [])
      : listing.image ? [listing.image] : [];
  const posted = formatDate(listing.createdAt);
  const available = formatDate(listing.availableFrom);
  // Optional fields: listings posted before they existed simply don't show them.
  const furnishing = furnishingLabel(listing.furnishing);
  // GA4 event details: listing id, room or requirement, and city (no personal data).
  const eventParams = listingEventParams(listing.id, listing.listingKind, url.replace(/^https?:\/\/[^/]+/, ""));

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      isRequirement ? {
        "@type": "WebPage",
        name: listingName(listing),
        description: listing.description || `Looking for a ${listing.propertyType} in ${listing.location}`,
        url,
        ...(listing.createdAt ? { datePublished: listing.createdAt } : {}),
      } : {
        // The page itself is the listing: RealEstateListing (a WebPage) carries
        // when it was posted, and is about the Accommodation on offer.
        "@type": "RealEstateListing",
        "@id": `${url}#listing`,
        name: listingName(listing),
        url,
        ...(listing.createdAt ? { datePosted: listing.createdAt } : {}),
        mainEntity: { "@id": `${url}#accommodation` },
      },
      isRequirement ? null : {
        // Accommodation is the semantically correct schema.org type for a rental
        // listing (Product/Offer is built for things you buy, not rent).
        "@type": "Accommodation",
        "@id": `${url}#accommodation`,
        name: listingName(listing),
        description: listing.description || `${listing.propertyType} in ${listing.location}`,
        url,
        image: photos.length ? photos : undefined,
        numberOfRooms: listing.bedrooms,
        numberOfBathroomsTotal: listing.bathrooms,
        amenityFeature: listing.tags.map((tag) => ({ "@type": "LocationFeatureSpecification", name: tag, value: true })),
        address: { "@type": "PostalAddress", streetAddress: listing.location, addressCountry: "IN" },
        offers: {
          "@type": "Offer",
          price: listing.rent,
          priceCurrency: "INR",
          availability: "https://schema.org/InStock",
          url,
          ...(listing.createdAt ? { validFrom: listing.createdAt } : {}),
          ...(listing.availableFrom ? { availabilityStarts: listing.availableFrom } : {}),
        },
      },
      breadcrumbJsonLd(crumbs),
    ].filter(Boolean),
  };

  const contactGate = (
    <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-4 text-center">
      <Lock className="mx-auto h-5 w-5 text-stone-500" />
      <p className="mt-2 text-sm font-semibold text-stone-800">Login to view contact details</p>
      <p className="mt-1 text-xs text-stone-500">Sign in to see the phone number and message {isRequirement ? "them" : "the owner"} directly.</p>
      <TrackedLoginLink params={eventParams} className="mt-3 flex items-center justify-center rounded-2xl bg-brand-800 px-4 py-3 text-sm font-semibold text-white">Login to continue</TrackedLoginLink>
    </div>
  );

  // The number itself isn't in the page: members ask for it (see ContactReveal),
  // which is logged and capped per day so numbers can't be scraped in bulk.
  const contactActions = (centered: boolean) => !isLoggedIn ? contactGate : listing.contactPhone ? (
    <ContactReveal listingId={listing.id} centered={centered} chatLabel={isRequirement ? "Chat" : "WhatsApp"} eventParams={eventParams} />
  ) : (
    <p className="text-sm text-stone-500">No contact number was provided for this listing.</p>
  );

  const preferences = (listing.preferences || []).map((id) => lifestylePreferences.find((item) => item.id === id)).filter(Boolean);

  const facts = isRequirement
    ? [
      ...(listing.ownerGender ? [{ icon: UserRound, label: "Gender", value: listing.ownerGender }] : []),
      { icon: Wallet, label: "Max budget", value: perMonth(listing.rent), money: true },
      { icon: HomeIcon, label: "Looking for", value: propertyTypeLabel(listing.propertyType) || "Flat" },
      { icon: Bed, label: listing.propertyType === "Apartment" ? "Flat size" : "Room type", value: requirementWantLabel(listing) },
      { icon: UsersRound, label: "Flatmate gender", value: listing.genderPreference || "Any" },
      ...(available ? [{ icon: CalendarDays, label: "Move-in", value: available }] : []),
      ...(furnishing ? [{ icon: Armchair, label: "Preferred furnishing", value: furnishing }] : []),
    ]
    : [
      { icon: Wallet, label: "Monthly rent", value: perMonth(listing.rent), money: true },
      { icon: Lock, label: "Security deposit", value: `₹${listing.deposit.toLocaleString("en-IN")}`, money: true },
      { icon: HomeIcon, label: "Property type", value: propertyTypeLabel(listing.propertyType) || "Flat" },
      { icon: Bed, label: "BHK", value: `${listing.bedrooms} BHK` },
      { icon: Bath, label: "Bathrooms", value: String(listing.bathrooms) },
      { icon: UsersRound, label: "Flatmate preference", value: listing.genderPreference || "Any" },
      { icon: CalendarDays, label: "Available from", value: available || "Now" },
      ...(furnishing ? [{ icon: Armchair, label: "Furnishing", value: furnishing }] : []),
    ];

  // Compact tiles: icon beside the text (above it on phones, so values like "₹4,000/month" never break); money facts are tinted green.
  const factGrid = (
    <dl className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-3">
      {facts.map(({ icon: Icon, label, value, ...fact }) => {
        const money = "money" in fact && fact.money;
        return (
          <div key={label} className={`flex flex-col items-start gap-2 rounded-2xl border p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-3.5 ${money ? "border-brand-100 bg-brand-50/60" : "border-stone-200 bg-white"}`}>
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl sm:h-10 sm:w-10 ${money ? "bg-brand-100 text-brand-600" : "bg-brand-50 text-brand-600"}`}><Icon className="h-5 w-5" /></span>
            <div className="min-w-0">
              <dt className="text-xs leading-4 text-stone-500">{label}</dt>
              <dd className={`mt-0.5 font-semibold text-stone-900 ${money ? "text-[15px] sm:text-base" : "text-sm"}`}>{value}</dd>
            </div>
          </div>
        );
      })}
    </dl>
  );

  const extras = (
    <>
      {listing.tags.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-stone-900">Amenities</h2>
          <div className="mt-3 flex flex-wrap gap-2">{listing.tags.map((item) => <span key={item} className="rounded-full bg-stone-100 px-3 py-2 text-sm text-stone-700">{item}</span>)}</div>
        </div>
      )}
      {preferences.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-stone-900">Lifestyle preferences</h2>
          <div className="mt-3 flex flex-wrap gap-2">{preferences.map((preference) => <span key={preference!.id} className="rounded-full bg-brand-50 px-3 py-2 text-sm text-brand-600">{preference!.icon} {preference!.label}</span>)}</div>
        </div>
      )}
      <div>
        <h2 className="text-lg font-semibold text-stone-900">Description</h2>
        <p className="mt-3 whitespace-pre-line text-sm leading-7 text-stone-600">{listing.description || "No description provided yet."}</p>
      </div>
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900"><ShieldAlert className="h-4 w-4" /> Stay safe</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900/80">{safetyTips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
      </div>
    </>
  );

  const withGallery = !isRequirement && photos.length > 0;
  const ownerCard = (
    <aside className={`w-full shrink-0 space-y-4 rounded-[1.5rem] border border-stone-200 bg-cream-50 p-5 ${withGallery ? "lg:flex lg:h-full lg:flex-col lg:justify-center" : "self-start lg:w-80"}`}>
      <div className="flex items-center gap-3">
        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl bg-brand-800 text-white">
          {listing.ownerPhoto ? <img src={listing.ownerPhoto} alt={ownerName} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center">{ownerName.trim().charAt(0).toUpperCase() || "F"}</div>}
        </div>
        <div>
          <p className="font-semibold text-stone-900">{ownerName}</p>
          <p className="text-sm text-stone-600">{isRequirement ? "Looking for a flat" : "Posted by"}</p>
        </div>
      </div>
      {contactActions(isRequirement)}
      <SaveListingButton listingId={listing.id} className="w-full rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-stone-700" />
    </aside>
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <TrackListingView params={eventParams} />
      <div className="min-h-screen bg-cream-50">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <Breadcrumbs crumbs={crumbs} />
          <div className="overflow-hidden rounded-[2rem] border border-stone-200 bg-white shadow-sm">
            {/* With photos, the contact card sits beside the gallery; otherwise beside the details. */}
            {withGallery && (
              <div className="grid gap-5 p-3 sm:p-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-stretch lg:gap-6 lg:p-5">
                <PhotoCarousel photos={photos} title={listingPhotoLabel(listing)} />
                {ownerCard}
              </div>
            )}
            <div className={`flex flex-col gap-8 p-5 sm:p-6 lg:flex-row lg:p-8 ${withGallery ? "pt-2 sm:pt-2 lg:pt-3" : ""}`}>
              <div className="min-w-0 flex-1 space-y-6">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">{listingH1(listing)}</h1>
                  {listingSubheading(listing) && <p className="mt-2 text-base font-medium text-stone-700">{listingSubheading(listing)}</p>}
                  <p className="mt-3 flex items-start gap-2 text-stone-600"><MapPin className="mt-1 h-4 w-4 shrink-0" /> {listing.location}</p>
                  {!isRequirement && listing.nearbyMetro && <p className="mt-2 flex items-start gap-2 text-sm text-stone-600"><TrainFront className="mt-0.5 h-4 w-4 shrink-0" /> Nearest metro: {listing.nearbyMetro} <span className="text-stone-500">(as given by the poster)</span></p>}
                  {posted && <p className="mt-2 flex items-center gap-2 text-sm text-stone-500"><Clock className="h-4 w-4" /> Posted {posted}</p>}
                </div>
                {factGrid}
                {extras}
              </div>
              {!withGallery && ownerCard}
            </div>
          </div>


          {links.length > 0 && (
            <nav aria-label="More like this" className="mt-10">
              <h2 className="text-xl font-semibold text-stone-900">More like this</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {links.map(([text, href]) => <li key={href}><Link href={href} className="inline-flex min-h-11 items-center rounded-full border border-stone-200 bg-white px-4 py-2 text-sm text-stone-700 hover:border-brand-300 hover:text-brand-700">{text}</Link></li>)}
              </ul>
            </nav>
          )}

          {related.length > 0 && (
            <section className="mt-10">
              <h2 className="text-xl font-semibold text-stone-900">Similar listings</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{related.map((item) => <ListingCard key={item.id} listing={item} />)}</div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
