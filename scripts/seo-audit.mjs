// Crawls a running FlatFolks (local `npm run build && npm start`, or any base
// URL) and checks every landing page and sitemap URL. Writes a CSV of every
// generated page and exits non-zero when a check fails.
//
//   npm run seo-audit                       # http://localhost:3000
//   npm run seo-audit -- --base http://localhost:3001 --out report.csv
//
// Pages crawled: every city and place × (hub + every page type in
// src/seo/keywords.ts), the national pages, every URL in the sitemaps, and
// every redirect FlatFolks promises (roommate/room-partner → flatmates, the
// old /greater-noida/noida pages, moved listings).
// Failures:
//   - on every page that renders: <title> over 60 characters, a meta
//     description outside 120–160, a title another URL also has;
//   - on indexable pages (no noindex, self-canonical): not exactly one <h1>,
//     JSON-LD that doesn't parse, an <img> without alt, fewer listings than
//     MIN_LISTINGS_TO_INDEX (unless ALWAYS_INDEXED), a link that 404s/410s;
//   - a canonical pointing at a page that isn't indexable;
//   - a sitemap URL that doesn't answer 200 or isn't indexable;
//   - a listing URL without a locality (/{city}/{slug} or /property/{id}),
//     from every ItemList and the listings sitemap;
//   - a promised redirect that doesn't answer 301.
// Shared H1s and listing sets between indexable pages are reported as notes.

import { writeFileSync } from "node:fs";
import { allIntents, allPlaceTrails, ALWAYS_INDEXED, cities, MIN_LISTINGS_TO_INDEX, placePath } from "@/lib/seo/listings";

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, index, all) => (arg.startsWith("--") ? [...pairs, [arg.slice(2), all[index + 1]]] : pairs), []));
const base = (args.base || "http://localhost:3000").replace(/\/$/, "");
const out = args.out || "seo-pages-report.csv";
const concurrency = Number(args.concurrency) || 6;

async function fetchPage(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      // A crawler user agent, so Next.js renders metadata in <head> the way search engines get it
      // (for browsers it streams it into the body).
      const response = await fetch(url, { redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html) flatfolks-seo-audit" } });
      return { status: response.status, location: response.headers.get("location"), html: response.status === 200 ? await response.text() : "" };
    } catch (error) {
      if (attempt >= 2) return { status: 0, location: null, html: "", error: String(error) };
    }
  }
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index], index);
    }
  }));
  return results;
}

const decode = (text) => text.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "").trim();
const attr = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];

function parse(html) {
  // Metadata is read from the whole document: it's in <head> for crawlers, but streamed tags land in <body>.
  const head = html;
  const metas = [...head.matchAll(/<meta\b[^>]*>/g)].map((match) => match[0]);
  const meta = (name) => decode(attr(metas.find((tag) => attr(tag, "name") === name) || "", "content") || "");
  const canonical = attr(head.match(/<link\b[^>]*rel="canonical"[^>]*>/)?.[0] || "", "href") || "";
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((match) => decode(match[1]));
  const jsonLd = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  let jsonLdOk = true;
  const graphs = [];
  for (const block of jsonLd) {
    try { graphs.push(JSON.parse(block)); } catch { jsonLdOk = false; }
  }
  const nodes = graphs.flatMap((graph) => graph["@graph"] || [graph]);
  const itemList = nodes.find((node) => node["@type"] === "CollectionPage")?.mainEntity;
  const imgsMissingAlt = [...html.matchAll(/<img\b[^>]*>/g)].filter((match) => !/\balt=/.test(match[0])).length;
  const body = html.slice(html.indexOf("<body"));
  const links = [...new Set([...body.matchAll(/<a\b[^>]*href="(\/[^"#?]*)/g)].map((match) => match[1]))];
  return {
    title: decode(head.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] || ""),
    description: meta("description"),
    robots: meta("robots"),
    canonical,
    h1s,
    jsonLdOk,
    listingCount: itemList?.numberOfItems ?? "",
    listingSet: (itemList?.itemListElement || []).map((item) => item.url).sort().join(" "),
    listingUrls: (itemList?.itemListElement || []).map((item) => new URL(item.url).pathname),
    imgsMissingAlt,
    links,
  };
}

async function sitemapUrls() {
  const index = await fetchPage(`${base}/sitemap.xml`);
  if (index.status !== 200) return { urls: [], problems: [`sitemap.xml answered ${index.status}`] };
  const children = [...index.html.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
  const urls = [];
  const problems = [];
  for (const child of children) {
    const page = await fetchPage(`${base}${child}`);
    if (page.status !== 200) { problems.push(`${child} answered ${page.status}`); continue; }
    if (/<priority>\d\.\d{2,}<\/priority>/.test(page.html)) problems.push(`${child} has a priority with more than one decimal`);
    urls.push(...[...page.html.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname));
  }
  return { urls, problems };
}

function generatedPaths() {
  const paths = ["/", "/sharing-flat", "/flats-for-rent", "/flatmates", "/room-partner", "/about", "/contact"];
  for (const city of cities) {
    paths.push(placePath(city));
    for (const intent of allIntents) paths.push(placePath(city, [], intent.slug));
  }
  for (const { city, trail } of allPlaceTrails()) {
    paths.push(placePath(city, trail));
    for (const intent of allIntents) paths.push(placePath(city, trail, intent.slug));
  }
  return paths;
}

/**
 * URLs that must 301, with where to: roommate/room-partner at every city and place, and the fixed ones.
 * A listing's slug follows its title, which the owner or an admin can edit, so its target is a pattern.
 */
function promisedRedirects() {
  const out = [["/greater-noida/noida", "/noida"], ["/greater-noida/noida/sharing-flat", "/noida/sharing-flat"], ["/noida/2bhk-ddeaba4a", /^\/noida\/sector-73\/(?:[a-z0-9-]+-)?ddeaba4a$/]];
  const places = [...cities.map((city) => ({ city, trail: [] })), ...allPlaceTrails()];
  for (const { city, trail } of places) for (const slug of ["roommate", "room-partner"]) out.push([placePath(city, trail, slug), placePath(city, trail, "flatmates")]);
  return out;
}

const csvCell = (value) => {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const started = Date.now();
const { urls: inSitemaps, problems: sitemapProblems } = await sitemapUrls();
const sitemapSet = new Set(inSitemaps);
const paths = [...new Set([...generatedPaths(), ...inSitemaps])];
console.log(`Crawling ${paths.length} pages on ${base} (${inSitemaps.length} from sitemaps)…`);

const pages = await mapLimit(paths, concurrency, async (path) => {
  const response = await fetchPage(`${base}${path}`);
  const parsed = response.status === 200 ? parse(response.html) : undefined;
  const canonicalPath = parsed?.canonical ? new URL(parsed.canonical).pathname : "";
  const selfCanonical = canonicalPath === path || (path === "/" && canonicalPath === "/");
  const indexable = Boolean(parsed) && !/noindex/i.test(parsed.robots) && selfCanonical;
  return { path, status: response.status, location: response.location, ...parsed, canonicalPath, selfCanonical, indexable };
});

const failures = [...sitemapProblems];
const notes = [];
const staticPaths = new Set(["/", "/sharing-flat", "/flats-for-rent", "/flatmates", "/room-partner", "/about", "/contact", "/privacy-policy", "/terms"]);
const rendered = pages.filter((page) => page.status === 200);
const byPath = new Map(pages.map((page) => [page.path, page]));

// Titles shared by more than one URL (any URL that renders, indexable or not).
const titleUsers = new Map();
for (const page of rendered) if (page.title) titleUsers.set(page.title, [...(titleUsers.get(page.title) || []), page.path]);
for (const page of pages) page.duplicateTitle = page.status === 200 && (titleUsers.get(page.title) || []).length > 1;
for (const [titleText, group] of titleUsers) if (group.length > 1) failures.push(`same title on ${group.join(", ")}: ${titleText}`);

for (const page of pages) {
  const target = byPath.get(page.canonicalPath);
  page.canonicalTargetIndexable = page.status !== 200 ? "" : page.selfCanonical ? (page.indexable ? "yes" : "no") : target ? (target.indexable ? "yes" : "no") : "not crawled";
  if (page.status === 200 && !page.selfCanonical && page.canonicalTargetIndexable !== "yes") failures.push(`${page.path}: canonical points at ${page.canonicalPath}, which is ${page.canonicalTargetIndexable === "no" ? "noindex" : "not crawled"}`);
  if (sitemapSet.has(page.path) && page.status !== 200) failures.push(`${page.path}: in a sitemap but answered ${page.status}`);
  if (sitemapSet.has(page.path) && page.status === 200 && !page.indexable) failures.push(`${page.path}: in a sitemap but not indexable (${page.robots || "canonical " + page.canonicalPath})`);
  if (page.status !== 200) continue;
  if (!page.title || page.title.length > 60) failures.push(`${page.path}: title is ${page.title.length} characters: ${page.title}`);
  if (page.description.length < 120 || page.description.length > 160) failures.push(`${page.path}: description is ${page.description.length} characters`);
  if (!page.indexable) continue;
  if (page.h1s.length !== 1) failures.push(`${page.path}: ${page.h1s.length} <h1> elements`);
  if (!page.jsonLdOk) failures.push(`${page.path}: JSON-LD doesn't parse`);
  if (page.imgsMissingAlt) failures.push(`${page.path}: ${page.imgsMissingAlt} <img> without alt`);
  page.belowThreshold = page.listingCount !== "" && Number(page.listingCount) < MIN_LISTINGS_TO_INDEX && !ALWAYS_INDEXED.has(page.path) && !staticPaths.has(page.path);
  if (page.belowThreshold) failures.push(`${page.path}: indexable with ${page.listingCount} listings (threshold ${MIN_LISTINGS_TO_INDEX})`);
}

// Shared H1s and listing sets among indexable pages: notes, not failures.
const indexable = pages.filter((page) => page.indexable);
for (const [key, name] of [["h1", "H1"], ["listingSet", "listing set"]]) {
  const groups = new Map();
  for (const page of indexable) {
    const value = key === "h1" ? page.h1s[0] : page[key];
    if (!value) continue;
    groups.set(value, [...(groups.get(value) || []), page.path]);
  }
  for (const [value, group] of groups) if (group.length > 1) notes.push(`same ${name} on ${group.join(", ")}${key === "listingSet" ? "" : `: ${value}`}`);
}

// Listing URLs must carry a locality: /{city}/{locality}/.../{slug}.
const listingUrls = new Set([...rendered.flatMap((page) => page.listingUrls || []), ...inSitemaps.filter((path) => /-[0-9a-f]{8}$/.test(path) || path.startsWith("/property/"))]);
const noLocality = [...listingUrls].filter((path) => path.startsWith("/property/") || path.split("/").filter(Boolean).length < 3);
for (const path of noLocality) failures.push(`${path}: listing has no locality (fix its address or add the place to locations.ts)`);

// Promised redirects.
const redirects = promisedRedirects();
const redirectResults = await mapLimit(redirects, concurrency, async ([from, to]) => {
  const response = await fetchPage(`${base}${from}`);
  const location = response.location ? new URL(response.location, base).pathname : "";
  return { from, to, status: response.status, location };
});
for (const result of redirectResults) if (result.status !== 301 || !(result.to instanceof RegExp ? result.to.test(result.location) : result.location === result.to)) failures.push(`${result.from}: expected 301 to ${result.to}, got ${result.status}${result.location ? ` to ${result.location}` : ""}`);

// Internal links from indexable pages.
const crawled = new Map(pages.map((page) => [page.path, page.status]));
const linkTargets = [...new Set(indexable.flatMap((page) => page.links))].filter((link) => !crawled.has(link) && !/^\/(api|_next)\//.test(link));
const linkStatus = new Map(await mapLimit(linkTargets, concurrency, async (link) => [link, (await fetchPage(`${base}${link}`)).status]));
for (const [link, status] of crawled) linkStatus.set(link, status);
for (const page of indexable) for (const link of page.links) if ([404, 410].includes(linkStatus.get(link))) failures.push(`${page.path}: links to ${link}, which answers ${linkStatus.get(link)}`);

writeFileSync(out, [
  ["url", "status", "redirects_to", "listing_count", "indexable", "always_indexed", "in_sitemap", "title", "title_length", "duplicate_title", "description_length", "h1", "h1_count", "canonical", "canonical_target_indexable"].join(","),
  ...pages.map((page) => [page.path, page.status, page.location || "", page.listingCount, page.indexable ? "yes" : "no", ALWAYS_INDEXED.has(page.path) ? "yes" : "no", sitemapSet.has(page.path) ? "yes" : "no", page.title, page.title?.length ?? "", page.duplicateTitle ? "yes" : "no", page.description?.length ?? "", page.h1s?.[0] || "", page.h1s?.length ?? "", page.canonicalPath, page.canonicalTargetIndexable].map(csvCell).join(",")),
  ...redirectResults.map((result) => [result.from, result.status, result.location, "", "no", "no", "no", "", "", "no", "", "", "", "", ""].map(csvCell).join(",")),
].join("\n"));

const byStatus = pages.reduce((counts, page) => ({ ...counts, [page.status]: (counts[page.status] || 0) + 1 }), {});
const variant404s = pages.filter((page) => page.status === 404).length;
const count = (predicate) => pages.filter(predicate).length;
console.log(`\nSummary (${Math.round((Date.now() - started) / 1000)}s)`);
console.log(`  Total URLs:                         ${pages.length + redirectResults.length} (${pages.length} pages: ${Object.entries(byStatus).map(([status, n]) => `${n} × ${status}`).join(", ")}; ${redirectResults.length} redirect probes)`);
console.log(`  Indexable:                          ${indexable.length}`);
console.log(`  Variant pages answering 404:        ${variant404s}`);
console.log(`  Redirects (301) checked:            ${redirectResults.filter((result) => result.status === 301).length} of ${redirectResults.length}`);
console.log(`  Indexable below threshold (${MIN_LISTINGS_TO_INDEX}):     ${count((page) => page.belowThreshold)}  (ALWAYS_INDEXED pages exempt: ${[...ALWAYS_INDEXED].join(", ")})`);
console.log(`  Duplicate titles:                   ${count((page) => page.duplicateTitle)}`);
console.log(`  Canonicals to a noindex page:       ${count((page) => page.status === 200 && !page.selfCanonical && page.canonicalTargetIndexable !== "yes")}`);
console.log(`  Listings without a locality:        ${noLocality.length} (of ${listingUrls.size} listing URLs seen)`);
console.log(`Report: ${out}`);
if (notes.length) {
  console.log(`\nNotes (not failures):`);
  for (const note of notes) console.log(`  - ${note}`);
}
if (failures.length) {
  console.log(`\n${failures.length} problem${failures.length === 1 ? "" : "s"}:`);
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exitCode = 1;
} else {
  console.log("All checks passed.");
}
