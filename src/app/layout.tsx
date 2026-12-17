import type { Metadata, Viewport } from "next";
import { Inter, Manrope } from "next/font/google";
import Script from "next/script";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { ActivityPing } from "@/components/layout/activity-ping";
import { siteUrl as baseUrl } from "@/lib/site-url";
import "./globals.css";

// Self-hosted at build time; exposed as CSS variables that globals.css maps to
// font-sans (Inter, body) and font-display (Manrope, headings).
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

const GA_MEASUREMENT_ID = "G-VN0CYSJ8R4";

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  // The home page's title (it sets none of its own).
  title: { default: "FlatFolks – Rooms, Flats & Flatmates in Delhi NCR", template: "%s" },
  description: "FlatFolks (Flat Folks) helps you find rooms, flatmates, and shared accommodations, with direct contact with owners.",
  openGraph: {
    title: "FlatFolks – Rooms, Flats & Flatmates in Delhi NCR",
    description: "Find rooms, sharing flats and flatmates in Noida, Greater Noida, Delhi, Gurgaon & Jaipur. Free to list, contact owners directly, zero fees.",
    type: "website",
    siteName: "FlatFolks",
    locale: "en_IN",
    // No url here: pages without their own openGraph would inherit it and
    // report the homepage as their og:url.
  },
  twitter: { card: "summary_large_image" },
  verification: siteVerification(),
};

// Search Console and Bing Webmaster ownership tags, rendered only when their env var is set.
function siteVerification(): Metadata["verification"] {
  const google = process.env.NEXT_PUBLIC_GSC_VERIFICATION?.trim();
  const bing = process.env.NEXT_PUBLIC_BING_VERIFICATION?.trim();
  if (!google && !bing) return undefined;
  return { ...(google ? { google } : {}), ...(bing ? { other: { "msvalidate.01": bing } } : {}) };
}

// The site only ships a light theme; without this, some browsers apply an
// automatic dark-mode heuristic that double-inverts sections already styled
// dark (e.g. a dark button with white text), turning them black-on-black.
export const viewport: Viewport = {
  colorScheme: "light",
  // Lets env(safe-area-inset-bottom) report the iPhone home-indicator area,
  // which the mobile bottom nav pads itself by.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${manrope.variable} h-full antialiased`}
    >
      <head>
        {/* Google Analytics 4. This small snippet defines gtag() and queues the page view
            at once; gtag.js itself (about 1 s of a phone's processor time) loads below
            during idle time, and then sends everything queued. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GA_MEASUREMENT_ID}');`,
          }}
        />
      </head>
      {/* The footer pads itself below lg to stay clear of the mobile bottom nav. */}
      <body className="min-h-full flex flex-col">
        <Navbar />
        <div className="flex-1">{children}</div>
        <Footer />
        <ActivityPing />
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`} strategy="lazyOnload" />
      </body>
    </html>
  );
}
