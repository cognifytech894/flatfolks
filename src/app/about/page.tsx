import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeIndianRupee, Building2, Handshake, LockKeyhole, MapPin, MessageCircle, Rocket, ShieldCheck, Target, UsersRound } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import { SHOW_STATS, StatsRow } from "@/components/home/stats-row";
import { siteUrl as baseUrl } from "@/lib/site-url";
import { contactAddress } from "@/data/contact";

export const metadata: Metadata = {
  title: "About FlatFolks",
  description: "FlatFolks (Flat Folks, flatfolks.in) helps you find rooms, flats and flatmates in Delhi NCR and Jaipur. 100% free: no premium plan, no brokerage, no paid contacts.",
  alternates: { canonical: `${baseUrl}/about` },
  openGraph: { title: "About FlatFolks", description: "FlatFolks helps you find rooms, flats, and compatible flatmates, with direct contact with owners.", type: "website", siteName: "FlatFolks", url: `${baseUrl}/about` },
};

const offers = [
  [ShieldCheck, "Room and flat listings posted by owners and tenants", "bg-brand-50 text-brand-600"],
  [UsersRound, "Compatible flatmates based on lifestyle and budget", "bg-brand-50 text-brand-600"],
  [MapPin, "Smart location and budget search", "bg-brand-50 text-brand-600"],
  [MessageCircle, "Direct communication with owners and roommates", "bg-brand-50 text-brand-600"],
  [LockKeyhole, "Sign in with a one-time email code, no passwords", "bg-brand-50 text-brand-600"],
  [Handshake, "No-brokerage, transparent pricing", "bg-brand-50 text-brand-600"],
] as const;

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-cream-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <BackLink />

        <article className="mt-5 rounded-[2rem] border border-stone-200 bg-white p-7 shadow-sm sm:p-12">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-brand-600">About FlatFolks</p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-stone-950">
            Finding the Right Room Shouldn&apos;t Be Difficult.
          </h1>
          <p className="mt-6 text-lg leading-8 text-stone-600">
            At <b>FlatFolks</b> (Flat Folks), we believe that finding a room or the right flatmate should be simple, safe, and
            stress-free. Whether you&apos;re a student moving to a new city, a working professional relocating for a
            job, or someone looking to share a home, FlatFolks helps you find rooms and compatible
            flatmates&mdash;all in one place.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/search"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-800 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-900"
            >
              Find a room <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/flatmates"
              className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-5 py-3 text-sm font-semibold text-stone-700 shadow-sm transition hover:bg-cream-50"
            >
              Find a flatmate <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {SHOW_STATS && (
            <div className="mt-10">
              <StatsRow />
            </div>
          )}

          <div className="mt-12 grid gap-8 sm:grid-cols-2">
            <section>
              <span className="grid h-11 w-11 place-items-center rounded-full bg-brand-50 text-brand-600">
                <Target className="h-5 w-5" />
              </span>
              <h2 className="mt-3 text-2xl font-bold">Our Mission</h2>
              <p className="mt-3 leading-7 text-stone-600">
                Our mission is to make shared living easier by connecting people with rooms and
                flatmates through a modern, transparent, and user-friendly platform.
              </p>
            </section>
            <section>
              <span className="grid h-11 w-11 place-items-center rounded-full bg-brand-50 text-brand-600">
                <Rocket className="h-5 w-5" />
              </span>
              <h2 className="mt-3 text-2xl font-bold">Our Vision</h2>
              <p className="mt-3 leading-7 text-stone-600">
                To make room discovery and flatmate matching fast, reliable, and accessible for everyone.
              </p>
            </section>
          </div>

          <h2 className="mt-12 text-2xl font-bold">What We Offer</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {offers.map(([Icon, text, color]) => (
              <div key={text} className="flex items-center gap-3 rounded-xl border border-stone-100 bg-cream-50 p-4 text-sm font-medium text-stone-700">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${color}`}>
                  <Icon className="h-4.5 w-4.5" />
                </span>
                {text}
              </div>
            ))}
          </div>

          {/* What "free" means here, stated plainly. Names no other site. */}
          <section className="mt-12 rounded-2xl border border-brand-200 bg-brand-50 p-6 sm:p-8">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-white text-brand-600">
              <BadgeIndianRupee className="h-5 w-5" />
            </span>
            <h2 className="mt-3 text-2xl font-bold">100% free: no premium plan, no brokerage, no paid contact limits</h2>
            <ul className="mt-4 space-y-2 leading-7 text-stone-700">
              <li><b>No premium plan.</b> Posting a room, a flat or a requirement is free, and every post is shown the same way.</li>
              <li><b>No brokerage.</b> You deal with the owner, tenant or flatmate directly. FlatFolks takes no fee from either side.</li>
              <li><b>No paid contact limits.</b> Seeing a poster&apos;s number never costs money. The only cap is a daily limit that stops scrapers, the same for every member.</li>
            </ul>
          </section>

          <h2 className="mt-12 text-2xl font-bold">Why Choose FlatFolks?</h2>
          <p className="mt-3 leading-7 text-stone-600">
            We focus on trust, simplicity, and convenience. Every feature is designed to save you time and help you
            make informed decisions when choosing your next home. Whether you&apos;re searching for a private room, a
            shared apartment, or the perfect roommate, FlatFolks is here to make your journey easier.
          </p>

          <div className="mt-12 rounded-2xl bg-brand-800 p-8 text-center sm:p-10">
            <h2 className="text-2xl font-bold text-white">Ready to move smarter?</h2>
            <p className="mt-2 text-sm text-stone-300">
              Post your room or requirement for free, or start browsing.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href="/auth"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-800 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-900"
              >
                Get started <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/property"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Post a property
              </Link>
            </div>
          </div>

          <section className="mt-12">
            <h2 className="flex items-center gap-2 text-2xl font-bold"><Building2 className="h-5 w-5 text-brand-600" /> Where to find us</h2>
            <p className="mt-3 leading-7 text-stone-600">
              FlatFolks (Flat Folks) runs the website flatfolks.in from {contactAddress}.
            </p>
          </section>

          <p className="mt-10 border-t border-stone-200 pt-6 text-center text-lg font-semibold text-brand-600">
            FlatFolks &mdash; <i>Find Rooms. Find Flatmates. Move Smarter.</i>
          </p>
        </article>
      </div>
    </main>
  );
}
