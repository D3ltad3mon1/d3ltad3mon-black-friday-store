import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegister from "./PwaRegister";
import { Analytics } from "@vercel/analytics/next";
import { Montserrat } from "next/font/google";

// Montserrat family across the whole store (Craig, 2026-12-15): light 300
// for STORE in the logo, black 900 for D3LTA/headings, full range between.
const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
  variable: "--font-montserrat",
  display: "swap",
});

// Canonical domain (verified live 2026-12-09): https://d3ltastore.vercel.app/
// loads the store. The old https://d3ltad3mon-black-friday-store.vercel.app/
// still works too, but it is NOT the canonical URL.
const SITE_URL = "https://d3ltastore.vercel.app";
const SITE_NAME = "Deltastore";
const SITE_DESCRIPTION =
  "D3LTASTORE — Apps & tools, Craig's clothing designs and Gaming Hub. Open every day, discount prices every Friday. Pay on WhatsApp.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "D3LTASTORE — Apps, Clothing & Gaming Hub",
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: "D3LTASTORE — Apps, Clothing & Gaming Hub",
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "D3LTASTORE — Apps, Clothing and Gaming Hub",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "D3LTASTORE — Apps, Clothing & Gaming Hub",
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
  alternateName: "Deltastore",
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
    <html lang="en" suppressHydrationWarning className={`${montserrat.variable} dark`}>
      <head>
        {/* Dark mode is the DEFAULT for every visitor (Craig, 2026-12-15):
            first visit is dark regardless of phone setting; only a saved
            'light' choice from the toggle switches it off, and that choice
            is remembered. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('deltastore_theme');if(t==='light'){document.documentElement.classList.remove('dark')}else{document.documentElement.classList.add('dark')}}catch(e){document.documentElement.classList.add('dark')}",
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="font-sans bg-white text-ink antialiased dark:bg-neutral-950 dark:text-neutral-50">
        <PwaRegister />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
