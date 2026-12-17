"use client";

import Link from "next/link";
import { track, type ListingEventParams } from "@/lib/analytics";

/** The listing page's "Login to continue" link, sending a GA4 contact_login_required on click. */
export function TrackedLoginLink({ params, className, children }: { params: ListingEventParams; className?: string; children: React.ReactNode }) {
  return (
    <Link href="/auth" className={className} onClick={() => track("contact_login_required", params)}>
      {children}
    </Link>
  );
}
