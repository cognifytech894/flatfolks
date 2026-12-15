// Which landing pages exist and which Google may index (src/lib/seo/listings.ts
// pageExists / isScopeIndexable, configured in src/seo/keywords.ts).
//   npm run test:seo
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { allPlaceTrails, ALWAYS_INDEXED, cities, getIntent, isScopeIndexable, MIN_LISTINGS_TO_INDEX, pageExists } from "@/lib/seo/listings";
import { sitemapEntries } from "@/lib/seo/sitemap";

const city = (slug) => cities.find((c) => c.slug === slug);
const place = (cityItem, slug) => cityItem.places.find((p) => p.slug === slug);
const post = (location, extra = {}) => ({ id: crypto.randomUUID(), title: "Room", location, rent: 9000, ownerId: crypto.randomUUID(), status: "published", listingKind: "flat-offer", tags: [], ...extra });
const many = (n, location, extra) => Array.from({ length: n }, () => post(location, extra));

describe("one indexing rule", () => {
  test(`a listing page needs ${MIN_LISTINGS_TO_INDEX} genuine listings, at every level and for every page type`, () => {
    const delhi = city("delhi");
    const laxmi = place(delhi, "laxmi-nagar");
    for (const scope of [{ city: delhi }, { city: delhi, trail: [laxmi] }, { city: delhi, intent: getIntent("sharing-flat") }, { city: delhi, intent: getIntent("flats-for-rent") }]) {
      const flats = (n) => many(n, "Laxmi Nagar, Delhi", { propertyType: scope.intent?.slug === "sharing-flat" ? "Room" : "Flat" });
      assert.equal(isScopeIndexable(flats(MIN_LISTINGS_TO_INDEX - 1), scope), false);
      assert.equal(isScopeIndexable(flats(MIN_LISTINGS_TO_INDEX), scope), true);
    }
  });

  test("demo listings (no owner) don't count", () => {
    assert.equal(isScopeIndexable(many(3, "Laxmi Nagar, Delhi", { ownerId: undefined }), { city: city("delhi") }), false);
  });

  test("the main market's pages stay indexed with no listings", () => {
    const greaterNoida = city("greater-noida");
    assert.equal(isScopeIndexable([], { city: city("noida") }), true);
    assert.equal(isScopeIndexable([], { city: city("noida"), intent: getIntent("sharing-flat") }), true);
    assert.equal(isScopeIndexable([], { city: greaterNoida }), true);
    assert.equal(isScopeIndexable([], { city: greaterNoida, trail: [place(greaterNoida, "noida-extension")] }), true);
    assert.equal(ALWAYS_INDEXED.size, 4);
    // …but nothing else does: /greater-noida/flats-for-rent with 0 listings is noindex.
    assert.equal(isScopeIndexable([], { city: greaterNoida, intent: getIntent("flats-for-rent") }), false);
  });

  test("the cities sitemap lists only indexable pages", async () => {
    const paths = (await sitemapEntries("cities", many(2, "Laxmi Nagar, Delhi"))).map((entry) => entry.path);
    assert.ok(paths.includes("/noida") && paths.includes("/greater-noida") && paths.includes("/noida/sharing-flat"));
    assert.ok(!paths.includes("/delhi") && !paths.includes("/greater-noida/flats-for-rent"));
  });

  test("sitemap priorities print with one decimal", async () => {
    const { urlset } = await import("@/lib/seo/sitemap");
    assert.match(urlset([{ path: "/x", priority: 0.8 - 0.1 }]), /<priority>0\.7<\/priority>/);
  });
});

describe("which pages exist", () => {
  const noida = () => city("noida");
  const sector62 = () => place(noida(), "sector-62");
  const gaurCity1 = () => place(city("greater-noida"), "noida-extension").children.find((p) => p.slug === "gaur-city-1");

  test("hubs always exist; a city's core intent pages always exist", () => {
    assert.equal(pageExists([], { city: noida(), trail: [sector62()] }), true);
    for (const slug of ["sharing-flat", "flats-for-rent", "flatmates"]) assert.equal(pageExists([], { city: noida(), intent: getIntent(slug) }), true, slug);
  });

  test("keyword and place-level intent pages need a live listing", () => {
    assert.equal(pageExists([], { city: noida(), intent: getIntent("girls-rooms") }), false);
    assert.equal(pageExists([], { city: noida(), trail: [sector62()], intent: getIntent("sharing-flat") }), false);
    const room = post("Sector 62, Noida", { propertyType: "Room", genderPreference: "Female" });
    assert.equal(pageExists([room], { city: noida(), intent: getIntent("girls-rooms") }), true);
    assert.equal(pageExists([room], { city: noida(), trail: [sector62()], intent: getIntent("sharing-flat") }), true);
  });

  test("avenues have a hub only", () => {
    const greaterNoida = city("greater-noida");
    const extension = place(greaterNoida, "noida-extension");
    const trail = [extension, gaurCity1(), gaurCity1().children.find((p) => p.slug === "7th-avenue")];
    const rooms = many(5, "Tower 2, Gaur City 1, 7th Avenue", { propertyType: "Room" });
    assert.equal(pageExists(rooms, { city: greaterNoida, trail }), true);
    assert.equal(pageExists(rooms, { city: greaterNoida, trail, intent: getIntent("sharing-flat") }), false);
  });

  test("roommate and room-partner aren't place page types (they 301 to flatmates)", () => {
    assert.equal(getIntent("roommate"), undefined);
    assert.equal(getIntent("room-partner"), undefined);
  });

  test("single-room and shared-room filter on room type", () => {
    const rooms = [...many(3, "Sector 62, Noida", { propertyType: "Room", roomType: "private" })];
    assert.equal(isScopeIndexable(rooms, { city: noida(), intent: getIntent("single-room") }), true);
    assert.equal(pageExists(rooms, { city: noida(), intent: getIntent("shared-room") }), false);
  });
});

describe("places and listing URLs", () => {
  test("no city is a place under another city", () => {
    const citySlugs = new Set(cities.map((c) => c.slug));
    for (const { city: owner, trail } of allPlaceTrails()) for (const p of trail) assert.ok(!citySlugs.has(p.slug), `${p.slug} under ${owner.slug}`);
  });

  test("Noida listings stay on Noida's pages, never under Greater Noida", async () => {
    const paths = (await sitemapEntries("localities", many(3, "Sector 62, Noida"))).map((entry) => entry.path);
    assert.ok(paths.includes("/noida/sector-62"));
    assert.ok(!paths.some((path) => path === "/greater-noida/noida" || path.startsWith("/greater-noida/noida/")));
  });

  test("the listings sitemap has only /{city}/{locality}/.../{slug} URLs", async () => {
    const paths = (await sitemapEntries("listings", [post("Sector 62, Noida"), post("Sector 134"), post("Jaypee Klassic, Sector 134"), post("Sector 73, Noida", { title: "2bhk" })])).map((entry) => entry.path);
    assert.equal(paths.length, 3);
    assert.ok(paths.every((path) => !path.startsWith("/property/")), paths.join(" "));
    assert.ok(paths.some((path) => path.startsWith("/noida/sector-134/")));
    // Sector 73 has its own place, so its listings get a locality in the URL.
    assert.ok(paths.some((path) => /^\/noida\/sector-73\/2bhk-[0-9a-f]{8}$/.test(path)), paths.join(" "));
  });
});
