import type { Metadata } from "next";

// The admin console is a private tool, not content — keep it out of search
// results. The storefront (/) stays indexable.
export const metadata: Metadata = {
  title: "Admin — Deltastore",
  description:
    "Deltastore admin — manage products, orders, ads and store settings.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
