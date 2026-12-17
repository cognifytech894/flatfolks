import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { Breadcrumbs, breadcrumbJsonLd, type Crumb } from "@/components/seo/breadcrumbs";
import { ListingCard } from "@/components/seo/listing-card";
import { RichText } from "@/components/seo/rich-text";
import { GenderSelect } from "@/components/search/gender-select";
import { furnishingLabel, furnishingOptions, isFurnishing } from "@/data/furnishing";
import type { Listing } from "@/lib/database";
import { affordsRent, parseBudget, parseRent, rupees, withinBudget } from "@/lib/budget";
import { safeJsonLd } from "@/lib/json-ld";
import { listingsForVisitor } from "@/lib/visitor";
import { allIntents, baseUrl, childPlacesByListings, cities, inScope, intents, isScopeIndexable, isSeekerIntent, listingPath, pageExists, placePath, type Intent, type Scope } from "@/lib/seo/listings";
import { childPlaces, placeLabel, type City, type IntentSlug, type Place } from "@/lib/seo/locations";
import { listingName } from "@/lib/seo/listing-page";
import { placeBlurb } from "@/lib/seo/place-content";
import { popularSearches } from "@/lib/seo/popular";
import { genderWords, placeAliases } from "@/seo/keywords";

/** `budget` is a room-seeker's max rent; `rent` is what an owner charges, matched against requirements' max budgets. */
export type LandingFilters = { gender?: string; budget?: string; rent?: string; furnishing?: string };

// Copy for the national intent hubs (/sharing-flat, /flats-for-rent, /flatmates, /room-partner).
// The keyword variants (rooms-for-rent, girls-rooms…) exist per city and place only.
const nationalCopy: Partial<Record<IntentSlug, { h1: string; title: string }>> = {
  "sharing-flat": {
    h1: "Sharing Flats in Delhi, Noida, Greater Noida, Gurgaon & Ghaziabad",
    title: "Sharing Flat in Delhi NCR",
  },
  "flats-for-rent": {
    h1: "Flats for Rent in Delhi, Noida, Greater Noida, Gurgaon & Ghaziabad",
    title: "Flats for Rent in Delhi NCR",
  },
  flatmates: {
    h1: "Find Flatmates & Roommates",
    title: "Find Flatmates in Delhi NCR – No Brokerage | FlatFolks",
  },
  "room-partner": {
    h1: "Find a Room Partner",
    title: "How to Find a Room Partner in Delhi NCR | FlatFolks",
  },
};

function deepest(scope: Scope): Place | undefined {
  const trail = scope.trail || [];
  return trail[trail.length - 1];
}

function label(scope: Scope) {
  return scope.city ? placeLabel(scope.city, scope.trail || []) : undefined;
}

/** Society and avenue pages carry the wider area in their titles: "Gaur City 1, Greater Noida West". */
function titleLabel(scope: Scope) {
  const place = deepest(scope);
  const base = label(scope);
  if (!place || !place.kind || place.kind === "locality") return base;
  const area = (scope.trail || []).find((item) => item.areaName)?.areaName;
  return area ? `${base}, ${area}` : base;
}

function isSmallPlace(scope: Scope) {
  const kind = deepest(scope)?.kind;
  return kind === "society" || kind === "avenue";
}

function bhkSummary(listings: Listing[]): string {
  const sizes = [...new Set(listings.filter((listing) => listing.listingKind !== "flat-requirement" && (listing.propertyType === "Flat" || listing.propertyType === "Apartment")).map((listing) => listing.bedrooms))].sort((a, b) => a - b);
  if (!sizes.length) return "";
  return sizes.length === 1 ? `${sizes[0]} BHK` : `${sizes.slice(0, -1).join(", ")} & ${sizes[sizes.length - 1]} BHK`;
}

// Hand-picked title and heading for single pages, keyed by path, where search
// already shows the page for a phrase we want it to carry.
const pageTitles: Record<string, string> = {
  "/noida/flatmates": "Flats and Flatmates in Noida",
};

/** A hub's own name: "Noida", "Sector 62", "Greater Noida West", "Gaur City 1", "Gaur City 1 7th Avenue". */
function hubName(scope: Scope): string {
  const trail = scope.trail || [];
  const place = deepest(scope);
  if (!place) return scope.city!.name;
  if (place.kind === "avenue") return `${trail[trail.length - 2].name} ${place.name}`;
  return place.areaName || place.name;
}

/** What a hub sits in: the city for a locality, the area ("Greater Noida West") for a society; none for a city or avenue. */
function hubParent(scope: Scope): string | undefined {
  const trail = scope.trail || [];
  const place = deepest(scope);
  if (!place || place.kind === "avenue") return undefined;
  if (trail.length === 1) return scope.city!.name;
  return trail.find((item) => item.areaName)?.areaName || trail[trail.length - 2].name;
}

/**
 * Every place hub's title has one pattern:
 * "Rooms, Flats & Flatmates in {Place}, {Parent} | FlatFolks", dropping the
 * parent, then the brand, until it fits 60 characters.
 */
function hubTitle(scope: Scope): string {
  const base = `Rooms, Flats & Flatmates in ${hubName(scope)}`;
  const parent = hubParent(scope);
  const candidates = [parent ? `${base}, ${parent} | FlatFolks` : "", `${base} | FlatFolks`, parent ? `${base}, ${parent}` : "", base];
  return candidates.find((candidate) => candidate && candidate.length <= 60) || base;
}

function heading(scope: Scope): string {
  if (pageTitles[landingPath(scope)]) return pageTitles[landingPath(scope)];
  const place = label(scope);
  if (!place) return scope.intent ? nationalCopy[scope.intent.slug]?.h1 || scope.intent.label : "Sharing Flats, Flats for Rent & Flatmates";
  if (scope.intent) return `${scope.intent.label} in ${place}`;
  return `Rooms, Flats & Flatmates in ${hubName(scope)}`;
}

/** Page titles as they read in search results: "Sharing Flat in Greater Noida"; hubs follow hubTitle. */
function title(scope: Scope): string {
  if (pageTitles[landingPath(scope)]) return pageTitles[landingPath(scope)];
  const place = titleLabel(scope);
  if (!place) return scope.intent ? nationalCopy[scope.intent.slug]?.title || scope.intent.label : heading(scope);
  if (!scope.intent) return hubTitle(scope);
  // "Girls Rooms for Rent in Gaur City 2, Greater Noida West"; without the area when that runs past 60 characters.
  const full = scope.intent.slug === "flatmates" && !scope.trail?.length ? `How to Find Flatmates in ${place}` : `${scope.intent.label} in ${place}`;
  return full.length <= 60 ? full : `${scope.intent.label} in ${label(scope)}`;
}

/** The keyword-variant page types from src/seo/keywords.ts (rooms-for-rent, single-room, gender pages…). */
function isKeywordIntent(intent: Intent | undefined): boolean {
  return intent?.kind === "variant" || intent?.kind === "gender";
}

const isOfferListing = (listing: Listing) => listing.listingKind !== "flat-requirement";

/** "1 room for rent", "4 rooms for rent". */
function countOf(count: number, noun: [string, string]) {
  return `${count} ${noun[count === 1 ? 0 : 1]}`;
}

function rentRange(items: Listing[]) {
  const rents = items.map((listing) => listing.rent);
  if (!rents.length) return "";
  const low = Math.min(...rents), high = Math.max(...rents);
  return low === high ? rupees(low) : `${rupees(low)} to ${rupees(high)}`;
}

function medianRent(items: Listing[]) {
  const rents = items.map((listing) => listing.rent).sort((a, b) => a - b);
  if (!rents.length) return 0;
  const middle = Math.floor(rents.length / 2);
  return rents.length % 2 ? rents[middle] : Math.round((rents[middle - 1] + rents[middle]) / 2);
}

/**
 * Joins whole sentences into a meta description of 140–160 characters: the
 * first and last always, the optional ones in order while they fit.
 */
function fitDescription(first: string, optional: string[], last: string) {
  let text = first;
  for (const sentence of optional) {
    if (`${text} ${sentence} ${last}`.length <= 160) text = `${text} ${sentence}`;
    if (`${text} ${last}`.length >= 140) break;
  }
  return `${text} ${last}`;
}

function keywordDescription(intent: Intent, place: string, matches: Listing[]) {
  const offers = matches.filter(isOfferListing);
  const range = rentRange(offers);
  const first = matches.length
    ? `${countOf(matches.length, intent.noun)} in ${place}${range ? `, ${range}/month` : ""}.`
    : `Find ${intent.label.toLowerCase()} in ${place} on FlatFolks.`;
  const words = intent.gender ? genderWords[intent.gender].synonyms : undefined;
  return fitDescription(first, [
    ...(words ? [`For ${words[0]}, ${words[1]} and ${words[2]} only.`] : []),
    intent.seeker ? "See their budget and preferences." : "See rent, deposit and photos.",
    "Posted directly, not by brokers.",
    "Free to post yours.",
  ], intent.seeker ? "Contact them directly, zero fees." : "Contact owners directly, zero fees.");
}

/**
 * Keeps a description at 120–160 characters, the length search results show
 * whole: drops trailing sentences while it's longer, adds one while shorter.
 */
function withinLength(text: string): string {
  let sentences = text.match(/[^.!?]+[.!?]+(?=\s|$)/g)?.map((sentence) => sentence.trim()) || [text];
  while (sentences.join(" ").length > 160 && sentences.length > 1) sentences = sentences.slice(0, -1);
  let out = sentences.join(" ");
  // One sentence that's still too long ends at its last clause that fits.
  if (out.length > 160) {
    const cut = Math.max(out.lastIndexOf(", ", 158), out.lastIndexOf(": ", 158), out.lastIndexOf(" and ", 158));
    out = `${out.slice(0, cut > 80 ? cut : out.lastIndexOf(" ", 158)).replace(/[,:;\s]+$/, "")}.`;
  }
  for (const extra of ["Contact them directly, zero fees.", "Free to post your own."]) if (out.length < 120 && `${out} ${extra}`.length <= 160) out = `${out} ${extra}`;
  return out;
}

function description(scope: Scope, matches: Listing[]): string {
  const node = deepest(scope);
  const keywordPlace = titleLabel(scope);
  if (scope.intent && isKeywordIntent(scope.intent) && keywordPlace) return keywordDescription(scope.intent, keywordPlace, matches);
  if (!scope.intent && node?.seo?.description) return node.seo.description;
  const place = titleLabel(scope) || "Delhi NCR";
  const offers = matches.filter((listing) => listing.listingKind !== "flat-requirement");
  const cheapest = offers.length ? Math.min(...offers.map((listing) => listing.rent)) : 0;
  const from = cheapest ? ` from ${rupees(cheapest)}/month` : "";
  const count = matches.length;
  switch (scope.intent?.slug) {
    case "sharing-flat": return count
      ? `${count} sharing flat${count === 1 ? "" : "s"} in ${place}${from}: private and shared rooms in 2 and 3 BHK flats. Contact current tenants and owners directly, with no brokerage.`
      : `Find a sharing flat or flat share in ${place}: private and shared rooms in 2 and 3 BHK flats, posted by current tenants and owners. No brokerage, direct contact.`;
    case "flats-for-rent": return count
      ? `${count} flat${count === 1 ? "" : "s"} for rent in ${place}${from}${bhkSummary(matches) ? ` (${bhkSummary(matches)})` : ""}, posted directly by owners and tenants. Compare rent, deposit and amenities, with no brokerage.`
      : `Flats for rent in ${place}, posted directly by owners and tenants. Compare rent, deposit and amenities, with no brokerage.`;
    case "flatmates": return count
      ? `${count} ${count === 1 ? "person" : "people"} looking for a flatmate or room in ${place}. See their budget, preferred flatmate and lifestyle, and contact them directly on FlatFolks.`
      : `Find flatmates, roommates and rooms in ${place}: see people's budget, preferred flatmate and lifestyle, and contact them directly on FlatFolks.`;
    case "room-partner": return count
      ? `${count} ${count === 1 ? "person" : "people"} looking for a room partner in ${place}. See their budget and preferences, and contact them directly.`
      : `Find a room partner in ${place}: see people's budget and preferences, and contact them directly, with no brokerage.`;
    default: {
      const counts = intents.map((intent) => [intent, matches.filter((listing) => intent.matches(listing)).length] as const).filter(([, n]) => n > 0);
      const mix = counts.length ? `: ${counts.map(([intent, n]) => countOf(n, intent.noun)).join(", ")}` : "";
      return isSmallPlace(scope)
        ? `Flats, flatmates and sharing flats in ${place}${mix}${from}. Browse rooms and rental flats posted directly by residents on FlatFolks.`
        : `Sharing flats, flats for rent and flatmates in ${place}${mix}${from}. Popular areas and current listings, all with no brokerage.`;
    }
  }
}

export function landingPath(scope: Scope): string {
  if (scope.city) return placePath(scope.city, scope.trail, scope.intent?.slug);
  return scope.intent ? `/${scope.intent.slug}` : "/";
}

export function crumbsFor(city: City | undefined, trail: Place[] = []): Crumb[] {
  const crumbs: Crumb[] = [{ name: "Home", href: "/" }];
  if (!city) return crumbs;
  crumbs.push({ name: city.name, href: placePath(city) });
  trail.forEach((place, index) => crumbs.push({ name: place.displayName && index === 0 ? place.areaName || place.name : place.name, href: placePath(city, trail.slice(0, index + 1)) }));
  return crumbs;
}

function applyFilters(listings: Listing[], filters: LandingFilters): Listing[] {
  const budget = Number(filters.budget) || undefined;
  const rent = Number(filters.rent) || undefined;
  return listings.filter((listing) =>
    (listing.listingKind === "flat-requirement" ? affordsRent(listing, rent) : withinBudget(listing, budget))
    && (!filters.furnishing || listing.furnishing === filters.furnishing)
    && (!filters.gender || filters.gender === "Any" || (listing.genderPreference || "Any") === "Any" || listing.genderPreference === filters.gender));
}

/** Only the filters these pages understand; tracking params like utm_* don't make a page a filtered view. */
export function pickFilters(searchParams: Record<string, string | string[] | undefined>): LandingFilters {
  const value = (key: string) => {
    const raw = searchParams[key];
    return (Array.isArray(raw) ? raw[0] : raw) || undefined;
  };
  const furnishing = value("furnishing");
  const budget = parseBudget({ budget: value("budget") });
  const rent = parseRent(value("rent"));
  return { gender: value("gender"), budget: budget ? String(budget) : undefined, rent: rent ? String(rent) : undefined, furnishing: isFurnishing(furnishing) ? furnishing : undefined };
}

function hasFilters(filters: LandingFilters) {
  return Object.values(filters).some(Boolean);
}

export function landingMetadata(scope: Scope, listings: Listing[], filters: LandingFilters): Metadata {
  const matches = listings.filter((listing) => inScope(listing, scope));
  const pageTitle = title(scope);
  const pageDescription = withinLength(description(scope, matches));
  // Every page is its own canonical; page types that would only repeat another redirect instead (src/proxy.ts).
  const canonical = `${baseUrl}${landingPath(scope)}`;
  // Filtered views (budget, gender) are for visitors, not separate search
  // results: they point back at the clean page and stay out of the index.
  const indexable = !hasFilters(filters) && isScopeIndexable(listings, scope);
  return {
    title: pageTitle,
    description: pageDescription,
    alternates: { canonical },
    robots: indexable ? undefined : { index: false, follow: true },
    openGraph: { title: pageTitle, description: pageDescription, url: canonical, type: "website" },
    twitter: { card: "summary_large_image", title: pageTitle, description: pageDescription },
  };
}

// Requirement pages ask an owner for their rent; room pages ask a seeker for their max budget.
const amountFields = {
  budget: { label: "Max budget (₹/month)", clear: "Clear budget", submit: "Search with this budget" },
  rent: { label: "Your rent (₹/month)", clear: "Clear rent", submit: "Search with this rent" },
} as const;

function FilterBar({ path, filters, field, withGender }: { path: string; filters: LandingFilters; field: keyof typeof amountFields; withGender: boolean }) {
  const copy = amountFields[field];
  const href = (next: LandingFilters) => {
    const query = new URLSearchParams(Object.entries({ ...filters, ...next }).filter(([, value]) => value) as [string, string][]);
    return query.size ? `${path}?${query}` : path;
  };
  // rel="nofollow" keeps crawlers from walking every filter combination.
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2">
      {/* A plain GET form so the amount works without JavaScript; the other active filters ride along as hidden fields. Empty unless the visitor typed one. */}
      <form action={path} method="get" className="flex min-h-11 items-center gap-2 rounded-full border border-stone-200 bg-white pl-3 focus-within:border-brand-400">
        <SlidersHorizontal className="h-4 w-4 shrink-0 text-brand-600" />
        <label htmlFor="amount-filter" className="text-sm font-medium text-stone-700">{copy.label}</label>
        <input id="amount-filter" name={field} type="number" min="1" inputMode="numeric" defaultValue={filters[field]} placeholder="₹" className="-my-3 w-24 bg-transparent py-3 text-sm font-semibold text-stone-900 outline-none placeholder:font-normal placeholder:text-stone-500" />
        {filters.gender && <input type="hidden" name="gender" value={filters.gender} />}
        {filters.furnishing && <input type="hidden" name="furnishing" value={filters.furnishing} />}
        {filters[field] && <Link rel="nofollow" href={href({ [field]: undefined })} aria-label={copy.clear} className="grid h-11 w-11 place-items-center rounded-full text-stone-500 hover:bg-stone-100 hover:text-stone-600"><X className="h-3.5 w-3.5" /></Link>}
        <button type="submit" aria-label={copy.submit} className="grid h-11 w-11 place-items-center rounded-full bg-brand-800 text-white hover:bg-brand-900"><Search className="h-3.5 w-3.5" /></button>
      </form>
      {withGender && <span className="mx-1 hidden h-5 w-px bg-stone-200 sm:block" />}
      {withGender && <GenderSelect filters={filters} path={path} />}
    </div>
  );
}

/** Furnishing mix of the listings that state one, e.g. "2 furnished, 1 semi-furnished". */
function furnishingSummary(listings: Listing[]): string {
  return furnishingOptions
    .map((option) => [option, listings.filter((listing) => listing.furnishing === option.value).length] as const)
    .filter(([, count]) => count > 0)
    .map(([option, count]) => `${count} ${furnishingLabel(option.value)!.toLowerCase()}`)
    .join(", ");
}

function AtAGlance({ matches }: { matches: Listing[] }) {
  const offers = matches.filter((listing) => listing.listingKind !== "flat-requirement");
  if (!matches.length) return null;
  const rents = offers.map((listing) => listing.rent);
  const facts = [
    ...intents.map((intent) => [intent.label, String(matches.filter((listing) => intent.matches(listing)).length)] as const),
    ...(rents.length ? [["Rent range", rents.length > 1 && Math.min(...rents) !== Math.max(...rents) ? `${rupees(Math.min(...rents))} – ${rupees(Math.max(...rents))}` : rupees(rents[0])] as const] : []),
    ...(bhkSummary(matches) ? [["BHK options", bhkSummary(matches)] as const] : []),
    ...(furnishingSummary(offers) ? [["Furnishing", furnishingSummary(offers)] as const] : []),
  ];
  return (
    <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {facts.map(([name, value]) => (
        <div key={name} className="rounded-2xl border border-stone-200 bg-cream-50 p-3">
          <dt className="text-xs text-stone-500">{name}</dt>
          <dd className="mt-1 text-sm font-semibold text-stone-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Two or three sentences about the page, built from its own live listings:
 * how many, the rent range and median, how many are furnished, where in the
 * place most of them are, and the other names the place goes by.
 */
/** Cities with listings on a national intent page, most first. */
function citiesByCount(matches: Listing[], intent: Intent) {
  return cities
    .map((city) => ({ city, count: matches.filter((listing) => inScope(listing, { city, intent })).length }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count);
}

/** The national intent pages (/room-partner, /flatmates…): where the listings are and what they cost. */
function nationalIntro(intent: Intent, matches: Listing[]): string[] {
  const top = citiesByCount(matches, intent).slice(0, 3);
  const priced = intent.seeker ? matches : matches.filter(isOfferListing);
  const first = matches.length
    ? `FlatFolks has ${countOf(matches.length, intent.noun)} right now${top.length ? `, most in ${top.map(({ city, count }) => `${city.name} (${count})`).join(", ")}` : ""}.`
    : `There are no ${intent.noun[1]} on FlatFolks right now.`;
  const money = priced.length >= 3 ? ` ${intent.seeker ? "Budgets" : "Rents"} run ${rentRange(priced)} a month, with a median of ${rupees(medianRent(priced))}.` : "";
  return [`${first}${money}`, intent.explain("Delhi NCR and Jaipur")];
}

function introFor(scope: Scope, matches: Listing[]): string[] {
  const { city, intent } = scope;
  const place = label(scope);
  if (!city && intent) return nationalIntro(intent, matches);
  if (!city || !place) return [];
  const trail = scope.trail || [];
  const noun: [string, string] = intent ? intent.noun : ["listing", "listings"];
  const offers = matches.filter(isOfferListing);
  const range = rentRange(offers);
  const first = matches.length
    ? `FlatFolks has ${countOf(matches.length, noun)} in ${place} right now${range ? `, asking ${range} a month${offers.length >= 3 ? ` (median ${rupees(medianRent(offers))})` : ""}` : ""}.`
    : `There are no ${noun[1]} in ${place} on FlatFolks right now.`;

  const facts: string[] = [];
  const stated = offers.filter((listing) => listing.furnishing);
  if (stated.length >= 3) {
    const furnished = stated.filter((listing) => listing.furnishing !== "unfurnished").length;
    facts.push(`${Math.round((furnished / stated.length) * 100)}% of those that say are furnished or semi-furnished`);
  }
  const areas = childPlaces(city, trail).length
    ? childPlacesByListings(matches, city, trail).filter(({ count }) => count > 0).slice(0, 3).map(({ place: area }) => area.name)
    : [];
  if (areas.length) facts.push(`most are in ${areas.length === 1 ? areas[0] : `${areas.slice(0, -1).join(", ")} and ${areas[areas.length - 1]}`}`);
  const second = facts.length ? `${facts.join(", and ")[0].toUpperCase()}${facts.join(", and ").slice(1)}.` : "";

  const about = placeAliases[placePath(city, trail)]?.about;
  const explain = intent
    ? intent.explain(place)
    : `This page brings together sharing flats, flats for rent and people looking for flatmates in ${place}, all posted directly with no brokerage.`;
  return [[first, second].filter(Boolean).join(" "), [about, explain].filter(Boolean).join(" ")];
}

type Faq = { question: string; answer: string };

/** FAQs answered from the page's own listings, so every answer is specific and true. Price questions need 3 listings. */
/** FAQs for the national room-partner and flatmates pages: budgets, cities, splitting rent, safety. */
function nationalSeekerFaqs(intent: Intent, matches: Listing[]): Faq[] {
  const who = intent.slug === "room-partner" ? "room partner" : "flatmate";
  const top = citiesByCount(matches, intent);
  const faqs: Faq[] = [];
  if (matches.length >= 3) faqs.push({ question: `What budget do people looking for a ${who} have?`, answer: `The ${matches.length} people looking on FlatFolks right now have budgets of ${rentRange(matches)} a month, with a median of ${rupees(medianRent(matches))}.` });
  faqs.push({ question: `Where are people looking for a ${who}?`, answer: top.length
    ? `Right now: ${top.map(({ city, count }) => `[${city.name}](${placePath(city, [], "flatmates")}) (${count})`).join(", ")}.`
    : `Nobody right now. [Post your room](/property?intent=flatmate) and people looking in your area will find it.` });
  faqs.push({ question: `How do ${who}s usually split the rent?`, answer: "Most split the rent by room: a bigger room or one with its own bathroom pays more, and a shared room is split equally. The deposit, electricity, Wi-Fi, maid and cook are usually split equally. Agree on it, and on the notice period, before moving in." });
  faqs.push({ question: `How do I stay safe when meeting a ${who}?`, answer: "Meet in person and visit the flat before paying anything. Don't pay a deposit or token to someone you haven't met, get the rent, deposit and notice period in writing, and don't share OTPs or bank details." });
  faqs.push({ question: "Is there any brokerage on FlatFolks?", answer: "No. FlatFolks is free: no brokerage, no premium plan and no paid contact limits. You contact people directly." });
  return faqs;
}

function faqsFor(scope: Scope, matches: Listing[], listings: Listing[]): Faq[] {
  const { city, intent } = scope;
  if (!city && intent?.seeker) return nationalSeekerFaqs(intent, matches);
  if (!city) return [];
  const trail = scope.trail || [];
  const place = label(scope)!;
  const faqs: Faq[] = [];
  const offers = matches.filter(isOfferListing);
  const seekers = matches.filter((listing) => !isOfferListing(listing));

  // Rent (or budget), only with enough listings for the range to mean something.
  if (intent?.seeker) {
    if (seekers.length >= 3) faqs.push({ question: `What budget do people looking for a flatmate in ${place} have?`, answer: `The ${seekers.length} people looking for a place in ${place} on FlatFolks right now have budgets of ${rentRange(seekers)} a month, with a median of ${rupees(medianRent(seekers))}.` });
  } else if (offers.length >= 3) {
    const what = intent ? intent.noun : (["room or flat", "rooms and flats"] as [string, string]);
    faqs.push({ question: `What is the rent for a ${what[0]} in ${place}?`, answer: `The ${offers.length} ${what[1]} listed in ${place} on FlatFolks right now ask ${rentRange(offers)} a month, with a median of ${rupees(medianRent(offers))}. Rent depends on the room, the furnishing and how many people share the flat.` });
  }

  // What's here now.
  if (intent) {
    faqs.push(matches.length
      ? { question: `Are there ${intent.noun[1]} in ${place}?`, answer: `Yes. There ${matches.length === 1 ? "is" : "are"} ${countOf(matches.length, intent.noun)} in ${place} on FlatFolks right now. ${intent.explain(place)}` }
      : { question: `Are there ${intent.noun[1]} in ${place}?`, answer: `Not right now. ${intent.seeker ? "[Post your flat](/property?intent=flatmate) so people looking here can find you." : "[Post your requirement](/property?intent=flat) so people with a room free here can find you."}` });
  } else {
    const counts = intents.map((item) => [item, matches.filter((listing) => item.matches(listing)).length] as const).filter(([, n]) => n > 0);
    faqs.push({ question: `What can I find in ${place} on FlatFolks?`, answer: counts.length
      ? `Right now: ${counts.map(([item, n]) => `[${countOf(n, item.noun)}](${placePath(city, trail, item.slug)})`).join(", ")}.`
      : `Nothing yet. [Post your flat or room](/property?intent=flatmate), or [post what you're looking for](/property?intent=flat).` });
  }

  // Girls-only (or the other gender's) rooms.
  if (!intent?.seeker) {
    const askAbout = intent?.gender === "Female" ? "Male" : "Female";
    const genderPage = allIntents.find((item) => item.kind === "gender" && item.gender === askAbout && !item.noun[0].includes("flatmate"))!;
    const words = genderWords[askAbout];
    const genderScope = { city, trail, intent: genderPage };
    const count = listings.filter((listing) => inScope(listing, genderScope)).length;
    const link = pageExists(listings, genderScope) ? ` See [${genderPage.label.toLowerCase()} in ${place}](${placePath(city, trail, genderPage.slug)}).` : "";
    faqs.push({ question: `Are there ${words.plural}-only rooms in ${place}?`, answer: count
      ? `Yes. ${count === 1 ? `1 post in ${place} is` : `${count} posts in ${place} are`} for ${words.synonyms[0]} only, where the poster wants ${words.synonyms[2]} flatmates or tenants.${link}`
      : `Not right now. When someone in ${place} posts a room for ${words.synonyms[0]} or ${words.synonyms[1]} only, it will show here.` });
  }

  // Nearby places, linked on the same page type where that page exists.
  const near = nearbyPages(scope, listings).slice(0, 4);
  if (near.length) {
    const links = near.map((otherTrail) => `[${placeLabel(city, otherTrail)}](${placePath(city, otherTrail, intent?.slug)})`);
    faqs.push({ question: trail.length ? `Which areas are near ${place}?` : `Which areas of ${city.name} have the most listings?`, answer: `${trail.length ? "Nearby" : "Most listings are in"} ${links.slice(0, -1).join(", ")}${links.length > 1 ? " and " : ""}${links[links.length - 1]}.` });
  }

  faqs.push({ question: "Is there any brokerage on FlatFolks?", answer: "No. FlatFolks is free: no brokerage, no premium plan and no paid contact limits. You contact the owner, tenant or flatmate directly." });
  return faqs.slice(0, 6);
}

/**
 * Sibling places (or, on a city page, its areas), most listings first, whose
 * page of the same type exists: hubs always do, intent and keyword pages only
 * with a listing (src/lib/seo/listings.ts pageExists).
 */
function nearbyPages(scope: Scope, listings: Listing[]): Place[][] {
  const { city, intent } = scope;
  if (!city) return [];
  const trail = scope.trail || [];
  const parent = trail.slice(0, trail.length ? -1 : undefined);
  return childPlacesByListings(listings, city, parent)
    .filter(({ place: other }) => other !== trail[trail.length - 1])
    .map(({ place: other }) => [...parent, other])
    .filter((otherTrail) => pageExists(listings, { city, trail: otherTrail, intent }));
}

/** Links to the place's other page types and to the same page type in nearby places, only where those pages exist. */
function relatedLinks(scope: Scope, listings: Listing[]): { title: string; links: [string, string][] }[] {
  const { city, intent } = scope;
  // National intent pages link each city's page (room partner: its flatmates page, which room-partner URLs redirect to).
  if (!city) {
    if (!intent) return [];
    const target = intent.slug === "room-partner" ? intents.find((item) => item.slug === "flatmates")! : intent;
    return [{ title: `${target.label} by city`, links: cities.map((item) => [`${target.label} in ${item.name}`, placePath(item, [], target.slug)] as [string, string]) }];
  }
  const trail = scope.trail || [];
  const place = label(scope)!;
  const here = allIntents
    .filter((item) => item !== intent && pageExists(listings, { city, trail, intent: item }))
    .map((item) => [`${item.label} in ${place}`, placePath(city, trail, item.slug)] as [string, string]);
  const nearby = nearbyPages(scope, listings).slice(0, 8).map((otherTrail) =>
    [`${intent ? intent.label : "Rooms & flatmates"} in ${placeLabel(city, otherTrail)}`, placePath(city, otherTrail, intent?.slug)] as [string, string]);
  return [
    ...(here.length ? [{ title: `More in ${place}`, links: here }] : []),
    ...(nearby.length ? [{ title: trail.length ? "Nearby" : `Areas of ${city.name}`, links: nearby }] : []),
  ];
}

/**
 * The first card photo in page order ("main:{id}" on an intent page, "{section}:{id}" on a
 * place hub, where the same listing can show in several sections). On a phone it's the
 * largest image on screen, so only it is preloaded; every other card photo lazy-loads.
 */
function firstPhotoKey(intent: Intent | undefined, shown: Listing[], inPage: Listing[]): string | undefined {
  const hasPhoto = (listing: Listing) => listing.listingKind !== "flat-requirement" && Boolean(listing.image);
  if (intent) {
    const first = shown.find(hasPhoto);
    return first && `main:${first.id}`;
  }
  for (const section of intents) {
    const first = inPage.filter((listing) => section.matches(listing)).slice(0, 3).find(hasPhoto);
    if (first) return `${section.slug}:${first.id}`;
  }
  return undefined;
}

export async function LandingPage({ scope, listings: allListings, filters }: { scope: Scope; listings: Listing[]; filters: LandingFilters }) {
  // Requirement cards show who posted them only to signed-in members.
  const listings = await listingsForVisitor(allListings);
  const { city, intent } = scope;
  const trail = scope.trail || [];
  const path = landingPath(scope);
  const crumbs = [...crumbsFor(city, trail), ...(intent ? [{ name: intent.label, href: path }] : [])];
  const inPage = listings.filter((listing) => inScope(listing, scope));
  const shown = applyFilters(inPage, filters);
  const firstPhoto = firstPhotoKey(intent, shown, inPage);
  const place = label(scope);
  const postHref = isSeekerIntent(intent) ? "/property?intent=flat" : "/property?intent=flatmate";
  const faqs = faqsFor(scope, inPage, listings);
  const intro = introFor(scope, inPage);
  const placeKey = city ? placePath(city, trail) : undefined;
  const aliases = placeKey ? placeAliases[placeKey] : undefined;
  const blurb = placeKey && !intent ? placeBlurb(placeKey) : undefined;
  const related = relatedLinks(scope, listings);
  // City and locality hubs point at their indexable keyword pages.
  const popular = city && !intent && trail.length <= 1 ? popularSearches(listings, city, trail, 12) : [];


  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: heading(scope),
        url: `${baseUrl}${path}`,
        ...(city ? { about: { "@type": "Place", name: place, ...(aliases ? { alternateName: aliases.alternateNames } : {}), address: { "@type": "PostalAddress", addressLocality: city.name, addressRegion: city.state, addressCountry: "IN" } } } : {}),
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: inPage.length,
          itemListElement: inPage.slice(0, 20).map((listing, index) => ({ "@type": "ListItem", position: index + 1, url: `${baseUrl}${listingPath(listing)}`, name: listingName(listing) })),
        },
      },
      breadcrumbJsonLd(crumbs),
      ...(faqs.length ? [{
        "@type": "FAQPage",
        mainEntity: faqs.map((faq) => ({ "@type": "Question", name: faq.question, acceptedAnswer: { "@type": "Answer", text: faq.answer.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") } })),
      }] : []),
    ],
  };

  return (
    <main className="min-h-screen bg-cream-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs crumbs={crumbs} />
        <div className="rounded-[2rem] border border-stone-200 bg-white p-5 shadow-sm sm:p-9">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <h1 className="text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">{heading(scope)}</h1>
              {intro.map((paragraph) => <p key={paragraph} className="mt-3 text-sm leading-6 text-stone-600">{paragraph}</p>)}
            </div>
            <Link href={postHref} className="inline-flex shrink-0 items-center gap-2 self-start rounded-2xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-500/20 transition hover:bg-brand-700">
              <Plus className="h-4 w-4" />{isSeekerIntent(intent) ? "Add my requirement" : "Post your flat"}
            </Link>
          </div>

          {city && trail.length > 0 && <AtAGlance matches={inPage} />}
          {blurb && (
            <section className="mt-6 rounded-2xl border border-stone-200 bg-cream-50 p-5">
              <h2 className="text-base font-semibold text-stone-900">Living in {place}</h2>
              {blurb.map((paragraph) => <p key={paragraph} className="mt-2 text-sm leading-6 text-stone-600"><RichText text={paragraph} /></p>)}
            </section>
          )}
          {intent && <FilterBar path={path} filters={filters} field={isSeekerIntent(intent) ? "rent" : "budget"} withGender={!intent.gender} />}

          {intent ? (
            <section className="mt-6">
              <p className="text-sm text-stone-500">{shown.length} listing{shown.length === 1 ? "" : "s"}{hasFilters(filters) ? " match these filters" : ""}</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map((listing) => <ListingCard key={listing.id} listing={listing} preload={firstPhoto === `main:${listing.id}`} />)}</div>
              {shown.length === 0 && isSeekerIntent(intent) && filters.rent ? (
                // Only the owner's own number: no suggested amounts, no requirements below it.
                <div className="mt-2 rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-600">
                  <p className="text-base font-semibold text-stone-900">No one is looking at {rupees(Number(filters.rent))} right now.</p>
                  <Link href="/property?intent=flatmate" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-brand-600 px-5 py-2 font-semibold text-white hover:bg-brand-700">Post your flat</Link>
                </div>
              ) : shown.length === 0 && !isSeekerIntent(intent) && filters.budget ? (
                // Only the visitor's own budget: no suggested amounts, nothing above it.
                <div className="mt-2 rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-600">
                  <p className="text-base font-semibold text-stone-900">No rooms up to {rupees(Number(filters.budget))} right now.</p>
                  {/* A label for the budget field focuses it without JavaScript and leaves its value alone. */}
                  <label htmlFor="amount-filter" className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-full border border-stone-300 bg-white px-5 py-2 font-semibold text-stone-800 hover:border-brand-300 hover:text-brand-700">Change budget</label>
                  <p className="mt-6">Or post your requirement and owners can contact you.</p>
                  <Link href={`/property?intent=flat&budget=${filters.budget}`} className="mt-3 inline-flex min-h-11 items-center rounded-full bg-brand-600 px-5 py-2 font-semibold text-white hover:bg-brand-700">Post requirement</Link>
                </div>
              ) : shown.length === 0 && (
                <div className="mt-2 rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-600">
                  <p>{inPage.length ? "No listings match these filters." : `No ${intent.label.toLowerCase()} listings${place ? ` in ${place}` : ""} yet.`}</p>
                  <Link href={postHref} className="mt-3 inline-block font-semibold text-brand-600">Be the first to post one</Link>
                  {city && trail.length > 0 && pageExists(listings, { city, trail: trail.slice(0, -1), intent }) && <p className="mt-2"><Link href={placePath(city, trail.slice(0, -1), intent.slug)} className="font-semibold text-brand-600">See {intent.label.toLowerCase()} in {placeLabel(city, trail.slice(0, -1))}</Link></p>}
                </div>
              )}
            </section>
          ) : (
            intents.map((section) => {
              const sectionListings = inPage.filter((listing) => section.matches(listing)).slice(0, 3);
              return (
                <section key={section.slug} className="mt-10">
                  <div className="flex items-baseline justify-between gap-4">
                    <h2 className="text-xl font-semibold text-stone-900">{section.label} in {place}</h2>
                    {pageExists(listings, { ...scope, intent: section }) && <Link href={landingPath({ ...scope, intent: section })} className="inline-flex shrink-0 items-center gap-1 py-1 text-sm font-semibold text-brand-600 hover:underline">View all <ArrowRight className="h-4 w-4" /></Link>}
                  </div>
                  {sectionListings.length
                    ? <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{sectionListings.map((listing) => <ListingCard key={listing.id} listing={listing} preload={firstPhoto === `${section.slug}:${listing.id}`} />)}</div>
                    : <p className="mt-3 text-sm text-stone-500">No listings here yet. <Link href={postHref} className="font-semibold text-brand-600">Post yours</Link>.</p>}
                </section>
              );
            })
          )}

          {popular.length > 0 && (
            <section className="mt-10">
              <h2 className="text-lg font-semibold text-stone-900">Popular searches in {place}</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {popular.map((item) => <li key={item.href}><Link href={item.href} className="inline-flex min-h-11 items-center rounded-full border border-stone-200 bg-white px-4 py-2 text-sm text-stone-700 hover:border-brand-300 hover:text-brand-700">{item.label} <span className="ml-1.5 text-stone-500">({item.count})</span></Link></li>)}
              </ul>
            </section>
          )}

          {faqs.length > 0 && (
            <section className="mt-10">
              <h2 className="text-lg font-semibold text-stone-900">{place ? `Questions people ask about ${place}` : `Questions about finding ${intent?.slug === "room-partner" ? "a room partner" : "flatmates"}`}</h2>
              <div className="mt-3 divide-y divide-stone-100 rounded-2xl border border-stone-200">
                {faqs.map((faq) => (
                  <details key={faq.question} className="group p-4">
                    <summary className="cursor-pointer list-none py-2 font-medium text-stone-800 [&::-webkit-details-marker]:hidden">{faq.question}</summary>
                    <p className="mt-2 text-sm leading-6 text-stone-600"><RichText text={faq.answer} /></p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {related.map((group) => (
            <nav key={group.title} aria-label={group.title} className="mt-10">
              <h2 className="text-lg font-semibold text-stone-900">{group.title}</h2>
              <ul className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
                {group.links.map(([text, href]) => <li key={href}><Link href={href} className="inline-block py-1.5 text-sm text-brand-700 hover:underline">{text}</Link></li>)}
              </ul>
            </nav>
          ))}
        </div>
      </div>
    </main>
  );
}
