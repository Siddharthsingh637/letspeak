import type { MetadataRoute } from "next";
import { getSiteOrigin } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteOrigin();
  return [
    {
      url: `${siteUrl}/`,
      lastModified: new Date("2026-12-15T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 1,
    },
  ];
}
