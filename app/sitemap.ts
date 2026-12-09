import type { MetadataRoute } from "next";

const SITE_URL = "https://d3ltastore.vercel.app";

// Only the public storefront is listed — /admin is deliberately excluded
// (it is noindexed via app/admin/layout.tsx) and /api/* is not content.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${SITE_URL}/`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
  ];
}
