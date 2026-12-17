"use client";

import { useEffect } from "react";
import { track, type ListingEventParams } from "@/lib/analytics";

/** Sends one GA4 listing_view when a listing page opens. Renders nothing. */
export function TrackListingView({ params }: { params: ListingEventParams }) {
  const { listing_id, listing_kind, city } = params;
  useEffect(() => {
    track("listing_view", { listing_id, listing_kind, city });
  }, [listing_id, listing_kind, city]);
  return null;
}
