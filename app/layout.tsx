import type { Metadata } from "next";
import "./globals.css";

// Production domain: the Vercel project was renamed to "deltastore", but the
// rename did NOT change the domain — the store still lives here, and
// deltastore.vercel.app belongs to an unrelated site. Do not use it.
const SITE_URL = "https://d3ltad3mon-black-friday-store.vercel.app";
const SITE_NAME = "Deltastore";
const SITE_DESCRIPTION =
  "Deltastore — services and tools at Black Friday prices. Open only on Fridays in December 2026 — Dec 4, 11, 18, 25. Pay on WhatsApp.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Deltastore — Black Friday Store",
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: "Deltastore — Black Friday Store",
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Deltastore — Black Friday Store",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Deltastore — Black Friday Store",
    description: SITE_DESCRIPTION,
    images: ["/og-image.jpg"],
  },
  robots: {
    index: true,
    follow: true,
  },
  // Google Search Console verification: set NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
  // in the Vercel env vars to the code from Search Console (HTML-tag method).
  // No code is set yet — leave the env var unset until Craig adds it.
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? {
        verification: {
          google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
        },
      }
    : {}),
};

// Full JSON-LD schema for the store (Schema.org OnlineStore).
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "OnlineStore",
  name: SITE_NAME,
  alternateName: "Deltastore Black Friday Store",
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  image: `${SITE_URL}/og-image.jpg`,
  currenciesAccepted: "NGN",
  paymentAccepted: "WhatsApp",
  areaServed: "NG",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="bg-white text-ink antialiased">{children}</body>
    </html>
  );
}
