import type { Metadata } from "next";
import Link from "next/link";
import { Mail } from "lucide-react";
import { LegalPage } from "@/components/layout/legal-page";
import { contactEmail } from "@/data/contact";
import { siteUrl as baseUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Contact FlatFolks",
  description: "Get in touch with FlatFolks for help with your account or a listing, to report a problem or a suspicious post, or to suggest an area we should cover.",
  alternates: { canonical: `${baseUrl}/contact` },
  openGraph: { title: "Contact FlatFolks", type: "website", siteName: "FlatFolks", url: `${baseUrl}/contact` },
};

export default function ContactPage() {
  return (
    <LegalPage title="Contact Us">
      <p>
        Have a question, need help with your account or a listing, or want to report a suspicious listing or user? Email us and we&apos;ll get back
        to you as soon as we can.
      </p>

      <a
        href={`mailto:${contactEmail}`}
        className="flex items-center gap-4 rounded-2xl border border-stone-200 bg-cream-50 p-5 !no-underline transition hover:border-brand-200 hover:bg-brand-50"
      >
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-600">
          <Mail className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <small className="block text-xs font-medium text-stone-500">Email</small>
          <b className="block break-all text-base text-stone-900">{contactEmail}</b>
        </span>
      </a>

      <section>
        <h2>When you write to us</h2>
        <ul>
          <li>For a listing, include the link to the listing page.</li>
          <li>For your account, write from the email address you sign in with.</li>
          <li>To delete your account or data, say so in your email and we&apos;ll take care of it.</li>
        </ul>
      </section>

      <p>
        See also our <Link href="/privacy-policy">Privacy Policy</Link> and <Link href="/terms">Terms of Use</Link>.
      </p>
    </LegalPage>
  );
}
