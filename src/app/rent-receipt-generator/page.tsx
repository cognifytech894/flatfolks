import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Breadcrumbs, breadcrumbJsonLd } from "@/components/seo/breadcrumbs";
import { RentReceiptForm } from "@/components/tools/rent-receipt-form";
import { safeJsonLd } from "@/lib/json-ld";
import { siteUrl as baseUrl } from "@/lib/site-url";

const path = "/rent-receipt-generator";
const title = "Rent Receipt Generator for HRA";
const description = "Free rent receipt generator for HRA claims: enter the rent, landlord and months, then print or save one receipt per month as PDF. No login, nothing stored.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${baseUrl}${path}` },
  openGraph: { title, description, url: `${baseUrl}${path}`, type: "website", siteName: "FlatFolks" },
  twitter: { card: "summary_large_image", title, description },
};

const faqs = [
  { question: "What is a rent receipt for HRA?", answer: "A signed note from your landlord saying they received the month's rent from you. Salaried employees give these receipts to their employer to claim the House Rent Allowance (HRA) exemption, usually once a quarter or at the end of the financial year." },
  { question: "Is the landlord's PAN required?", answer: "Your employer needs the landlord's PAN when the rent you pay is more than ₹1 lakh in a year (over ₹8,333 a month). If the landlord has no PAN, a signed declaration from them saying so is used instead." },
  { question: "Do rent receipts need a revenue stamp?", answer: "Receipts for rent paid in cash above ₹5,000 should carry a ₹1 revenue stamp, signed across by the landlord. Rent paid by UPI, bank transfer or cheque leaves its own record, and employers don't usually ask for a stamp on those." },
  { question: "Is what I type saved anywhere?", answer: "No. The receipts are made in your browser. Nothing you type is sent to FlatFolks or stored, and closing the page clears it." },
  { question: "How do I save the receipts as a PDF?", answer: "Fill in the form, press Print or save as PDF, and pick \"Save as PDF\" as the printer. Each month prints as its own receipt. Have your landlord sign each one." },
];

export default function RentReceiptGeneratorPage() {
  const crumbs = [{ name: "Home", href: "/" }, { name: "Rent Receipt Generator", href: path }];
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: "FlatFolks Rent Receipt Generator",
        url: `${baseUrl}${path}`,
        description,
        applicationCategory: "FinanceApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: 0, priceCurrency: "INR" },
        publisher: { "@type": "Organization", name: "FlatFolks", url: baseUrl },
      },
      { "@type": "FAQPage", mainEntity: faqs.map((faq) => ({ "@type": "Question", name: faq.question, acceptedAnswer: { "@type": "Answer", text: faq.answer } })) },
      breadcrumbJsonLd(crumbs),
    ],
  };

  return (
    <main className="min-h-screen bg-cream-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <Breadcrumbs crumbs={crumbs} />
        <article className="rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm sm:p-10">
          <h1 className="text-3xl font-bold tracking-tight text-stone-950">Free Rent Receipt Generator for HRA</h1>
          <p className="mt-3 leading-7 text-stone-600">
            Make monthly rent receipts to claim HRA: fill in the tenant, landlord, address, rent and months, and get one receipt per month,
            ready to print or save as PDF. No login, and nothing you type leaves your browser.
          </p>

          <div className="mt-8">
            <RentReceiptForm />
          </div>

          <section className="mt-12">
            <h2 className="text-xl font-semibold text-stone-900">Questions about rent receipts for HRA</h2>
            <div className="mt-3 divide-y divide-stone-100 rounded-2xl border border-stone-200">
              {faqs.map((faq) => (
                <details key={faq.question} className="p-4">
                  <summary className="cursor-pointer list-none py-2 font-medium text-stone-800 [&::-webkit-details-marker]:hidden">{faq.question}</summary>
                  <p className="mt-2 text-sm leading-6 text-stone-600">{faq.answer}</p>
                </details>
              ))}
            </div>
          </section>

          <section className="mt-12 rounded-2xl bg-brand-800 p-6 text-center sm:p-8">
            <h2 className="text-xl font-bold text-white">Looking for a room or a flatmate?</h2>
            <p className="mt-2 text-sm text-brand-100">Rooms, sharing flats and flatmates across Delhi NCR and Jaipur, posted directly, with no brokerage.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link href="/sharing-flat" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-cream-100 px-5 py-2 text-sm font-semibold text-brand-800 hover:bg-white">Find a room <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/property?intent=flatmate" className="inline-flex min-h-11 items-center rounded-full border border-white/30 px-5 py-2 text-sm font-semibold text-white hover:bg-white/10">List your room free</Link>
            </div>
          </section>
        </article>
      </div>
    </main>
  );
}
