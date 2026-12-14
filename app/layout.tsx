import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegister from "./PwaRegister";
import { Analytics } from "@vercel/analytics/next";

// Canonical domain (verified live 2026-12-09): https://d3ltastore.vercel.app/
// loads the store. The old https://d3ltad3mon-black-friday-store.vercel.app/
// still works too, but it is NOT the canonical URL.
const SITE_URL = "https://d3ltastore.vercel.app";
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
  // PWA — installable as an app (manifest + icons in /public).
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: SITE_NAME,
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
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

export const viewport: Viewport = {
  themeColor: "#C8F542",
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
      <body className="bg-white text-ink antialiased">
        <PwaRegister />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
