import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "D3LTAD3MON BLACK FRIDAY STORE",
  description:
    "Services and tools at Black Friday prices. Open only on Fridays in December 2026 — Dec 4, 11, 18, 25.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-white text-ink antialiased">{children}</body>
    </html>
  );
}
