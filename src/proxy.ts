import { NextResponse, type NextRequest } from "next/server";
import { getListingById, getListingByIdSuffix, isDeletedListing } from "@/lib/database";
import { listingPath } from "@/lib/seo/listings";
import { getCity } from "@/lib/seo/locations";
import { REDIRECTED_INTENTS } from "@/seo/keywords";
import { isAllowedOrigin } from "@/lib/same-origin";

// A permanently deleted post's URL answers 410 Gone (not 404), which tells
// search engines the page is gone for good. Pages can't set a 410 status, so
// it's done here. Only URLs shaped like a listing ever reach the database.
const listingSlug = /^\/[a-z0-9-]+\/(?:[a-z0-9-]+\/)*[a-z0-9-]+-([0-9a-f]{8})$/;
const propertyId = /^\/property\/([0-9a-f-]{36})$/;

const goneHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>This post has been removed | FlatFolks</title></head>
<body style="font-family:system-ui,sans-serif;background:#f6ede3;color:#17201f;margin:0;padding:48px 16px"><main style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #ecdfd0;border-radius:24px;padding:32px">
<h1 style="margin:0 0 12px;font-size:26px">This post has been removed</h1><p style="color:#475569;line-height:1.6">It's no longer on FlatFolks. Find similar rooms and flatmates instead.</p>
<p><a href="/search" style="display:inline-block;background:#153d32;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">Search rooms and flatmates</a> &nbsp; <a href="/" style="color:#1a6b4b">Home</a></p></main></body></html>`;

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // API calls that change something must come from our own pages (CSRF).
  if (path.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    if (!isAllowedOrigin(request.headers.get("origin"), request.headers.get("host"))) {
      return NextResponse.json({ error: "Cross-site request refused." }, { status: 403 });
    }
    return NextResponse.next();
  }
  // Place and listing URLs are lowercase: /Noida/Sector-62 → /noida/sector-62.
  // (Done here because next.config redirects match paths case-insensitively.)
  if (/[A-Z]/.test(path)) {
    const url = request.nextUrl.clone();
    url.pathname = path.toLowerCase();
    return NextResponse.redirect(url, 308);
  }
  // /{city}/{place...}/roommate and /room-partner only repeated that place's
  // flatmates page, so they 301 there. The national /room-partner stays.
  const segments = path.split("/").filter(Boolean);
  const last = segments[segments.length - 1];
  if (segments.length >= 2 && REDIRECTED_INTENTS[last] && getCity(segments[0])) {
    return redirect301(request, `/${[...segments.slice(0, -1), REDIRECTED_INTENTS[last]].join("/")}`);
  }
  const id = path.match(propertyId)?.[1];
  const key = id || path.match(listingSlug)?.[1];
  if (!key) return NextResponse.next();
  // A listing whose title or place changed (or an old /property/{id} URL)
  // 301s to its current URL; a deleted one answers 410 Gone.
  const listing = await (id ? getListingById(id) : getListingByIdSuffix(key)).catch(() => undefined);
  if (listing) {
    const canonical = listingPath(listing);
    return canonical === path ? NextResponse.next() : redirect301(request, canonical);
  }
  if (await isDeletedListing(key).catch(() => false)) {
    return new NextResponse(goneHtml, { status: 410, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } });
  }
  return NextResponse.next();
}

function redirect301(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  return NextResponse.redirect(url, 301);
}

export const config = {
  // API calls (for the Origin check), and listing URLs: /property/{id} and
  // /{city}/.../{slug-xxxxxxxx}. Skips assets.
  matcher: ["/api/:path*", "/property/:id", "/((?!_next|api|blog|admin|auth|search|dashboard|profile|restore)[^/.]+)/:path+"],
};
