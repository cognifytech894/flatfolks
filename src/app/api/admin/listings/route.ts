import { NextResponse } from "next/server";
import { isAdminSession } from "@/lib/current-admin";
import { isUuid, jsonBody } from "@/lib/json-body";
import { setManagedByAdmin, updateListing } from "@/lib/database";
import { listingPath } from "@/lib/seo/listings";
import { publicErrorMessage } from "@/lib/public-error";

export const runtime = "nodejs";

const isText = (value: unknown) => typeof value === "string" && value.trim().length > 0 && value.length <= 200;

/**
 * Admin changes to any listing:
 * - { id, managedByAdmin }: managed posts are never removed for owner inactivity;
 * - { id, title?, location? }: fixes a post's title or address. A new address
 *   can move the post to another place page; its old URL 301s to the new one.
 */
export async function PATCH(request: Request) {
  if (!await isAdminSession()) return NextResponse.json({ error: "Admin login required." }, { status: 401 });
  const body = await jsonBody(request);
  if (!isUuid(body.id)) return NextResponse.json({ error: "id is required." }, { status: 400 });
  try {
    if (typeof body.managedByAdmin === "boolean") {
      await setManagedByAdmin(body.id, body.managedByAdmin);
      return NextResponse.json({ id: body.id, managedByAdmin: body.managedByAdmin });
    }
    if (body.title === undefined && body.location === undefined) return NextResponse.json({ error: "Send managedByAdmin, title or location." }, { status: 400 });
    if (body.title !== undefined && !isText(body.title)) return NextResponse.json({ error: "Title must be 1 to 200 characters." }, { status: 400 });
    if (body.location !== undefined && !isText(body.location)) return NextResponse.json({ error: "Location must be 1 to 200 characters." }, { status: 400 });
    const listing = await updateListing(body.id, { title: body.title as string | undefined, location: body.location as string | undefined });
    return NextResponse.json({ id: listing.id, title: listing.title, location: listing.location, path: listingPath(listing) });
  } catch (error) {
    return NextResponse.json({ error: publicErrorMessage(error, "Could not update listing.") }, { status: 404 });
  }
}
