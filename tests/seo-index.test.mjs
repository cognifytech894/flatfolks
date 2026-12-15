// A city page is indexed (and in the sitemap) once it has a real listing;
// Greater Noida, parent of the main market, is indexed even without one.
//   npm run test:seo
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { allPlaceTrails, canonicalScope, cities, getIntent, isScopeIndexable } from "@/lib/seo/listings";
import { sitemapEntries } from "@/lib/seo/sitemap";

const city = (slug) => cities.find((c) => c.slug === slug);
const post = (location, extra = {}) => ({ id: crypto.randomUUID(), title: "Room", location, rent: 9000, ownerId: crypto.randomUUID(), status: "published", listingKind: "flat-offer", tags: [], ...extra });

describe("city pages in Google", () => {
  test("a city with no listings is noindex", () => {
    for (const slug of ["delhi", "gurgaon", "ghaziabad", "faridabad", "jaipur", "noida"]) assert.equal(isScopeIndexable([], { city: city(slug) }), false, slug);
  });

  test("its first real listing makes it indexable", () => {
    assert.equal(isScopeIndexable([post("Laxmi Nagar, Delhi")], { city: city("delhi") }), true);
  });

  test("demo listings (no owner) don't count", () => {
    assert.equal(isScopeIndexable([post("Laxmi Nagar, Delhi", { ownerId: undefined })], { city: city("delhi") }), false);
  });

  test("Greater Noida and its always-indexed places stay indexed with no listings", () => {
    const greaterNoida = city("greater-noida");
    assert.equal(isScopeIndexable([], { city: greaterNoida }), true);
    for (const place of greaterNoida.places.filter((p) => p.alwaysIndex)) assert.equal(isScopeIndexable([], { city: greaterNoida, trail: [place] }), true, place.slug);
  });

  test("the cities sitemap lists only indexable city pages", async () => {
    const paths = (await sitemapEntries("cities", [post("Sector 62, Noida")])).map((entry) => entry.path);
    assert.ok(paths.includes("/noida") && paths.includes("/greater-noida"));
    for (const slug of ["delhi", "gurgaon", "ghaziabad", "faridabad", "jaipur"]) assert.ok(!paths.includes(`/${slug}`), slug);
  });

  test("no city is a place under another city", () => {
    const citySlugs = new Set(cities.map((c) => c.slug));
    for (const { city: owner, trail } of allPlaceTrails()) for (const place of trail) assert.ok(!citySlugs.has(place.slug), `${place.slug} under ${owner.slug}`);
  });

  test("Noida listings stay on Noida's pages, never under Greater Noida", async () => {
    const paths = (await sitemapEntries("localities", [post("Sector 62, Noida"), post("Sector 62, Noida")])).map((entry) => entry.path);
    assert.ok(!paths.some((path) => path.startsWith("/greater-noida/noida/") || path === "/greater-noida/noida"));
  });
});

describe("keyword pages (src/seo/keywords.ts)", () => {
  const noida = () => city("noida");
  const sector62 = () => noida().places.find((p) => p.slug === "sector-62");
  const room = (extra = {}) => post("Sector 62, Noida", { propertyType: "Room", ...extra });

  test("need MIN_LISTINGS_TO_INDEX (3) genuine listings", () => {
    const scope = { city: noida(), intent: getIntent("girls-rooms") };
    const two = [room({ genderPreference: "Female" }), room({ genderPreference: "Female" })];
    assert.equal(isScopeIndexable(two, scope), false);
    assert.equal(isScopeIndexable([...two, room({ genderPreference: "Female" }), room()], scope), true);
  });

  test("a page showing exactly an earlier page's listings is not indexed", () => {
    // Every room here is also a sharing flat, so rooms-for-rent repeats /noida/sharing-flat.
    const rooms = [room(), room(), room(), post("Sector 62, Noida", { propertyType: "Flat" })];
    assert.equal(isScopeIndexable(rooms, { city: noida(), intent: getIntent("sharing-flat") }), true);
    assert.equal(isScopeIndexable(rooms, { city: noida(), intent: getIntent("rooms-for-rent") }), false);
  });

  test("single-room and shared-room filter on room type", () => {
    const rooms = [room({ roomType: "private" }), room({ roomType: "private" }), room({ roomType: "private" }), room({ roomType: "shared" })];
    assert.equal(isScopeIndexable(rooms, { city: noida(), intent: getIntent("single-room") }), true);
    assert.equal(isScopeIndexable(rooms, { city: noida(), intent: getIntent("shared-room") }), false);
  });

  test("roommate is canonical to flatmates everywhere; room-partner only below city level", () => {
    const at = (trail, slug) => canonicalScope({ city: noida(), trail, intent: getIntent(slug) }).intent.slug;
    assert.equal(at([], "roommate"), "flatmates");
    assert.equal(at([sector62()], "roommate"), "flatmates");
    assert.equal(at([], "room-partner"), "room-partner");
    assert.equal(at([sector62()], "room-partner"), "flatmates");
    const seekers = [1, 2, 3, 4].map(() => post("Sector 62, Noida", { listingKind: "flat-requirement" }));
    assert.equal(isScopeIndexable(seekers, { city: noida(), intent: getIntent("roommate") }), false);
  });

  test("indexable keyword pages go in the sitemap, others don't", async () => {
    const rooms = [1, 2, 3].map(() => room({ roomType: "private", genderPreference: "Female" }));
    // A shared room too, so single-room isn't just a copy of sharing-flat.
    const paths = (await sitemapEntries("cities", [...rooms, room({ roomType: "shared" }), post("Sector 62, Noida", { propertyType: "Flat" })])).map((entry) => entry.path);
    assert.ok(paths.includes("/noida/single-room"));
    assert.ok(!paths.includes("/noida/roommate"));
    assert.ok(!paths.includes("/noida/shared-room"));
  });

  test("sitemap priorities print with one decimal", async () => {
    const { urlset } = await import("@/lib/seo/sitemap");
    assert.match(urlset([{ path: "/x", priority: 0.8 - 0.1 }]), /<priority>0\.7<\/priority>/);
  });
});

describe("listing URLs", () => {
  test("the listings sitemap has only /{city}/.../{slug} URLs", async () => {
    const paths = (await sitemapEntries("listings", [post("Sector 62, Noida"), post("Sector 134"), post("Jaypee Klassic, Sector 134")])).map((entry) => entry.path);
    assert.equal(paths.length, 2);
    assert.ok(paths.every((path) => !path.startsWith("/property/")), paths.join(" "));
    assert.ok(paths.some((path) => path.startsWith("/noida/sector-134/")));
  });
});
