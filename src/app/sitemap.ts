import type { MetadataRoute } from "next";
import { listedGenres } from "@/lib/catalog";
import { BRAND } from "@/lib/brand";
import { LANGS } from "@/lib/genres";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["", "/songs", ...LANGS.flatMap((l) => listedGenres(l)).map((g) => `/songs/${g}`)];
  return paths.flatMap((path) =>
    LANGS.map((lang) => ({
      url: `${BRAND.siteUrl}/${lang}${path}`,
      alternates: { languages: Object.fromEntries(LANGS.map((l) => [l, `${BRAND.siteUrl}/${l}${path}`])) },
    })),
  );
}
