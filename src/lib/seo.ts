import type { Metadata } from "next";
import { BRAND } from "./brand";
import type { Lang } from "./genres";

/** Canonical URL plus hreflang links for a page that exists in both languages. */
export function alternates(lang: Lang, path = ""): Metadata["alternates"] {
  return {
    canonical: `${BRAND.siteUrl}/${lang}${path}`,
    languages: {
      de: `${BRAND.siteUrl}/de${path}`,
      en: `${BRAND.siteUrl}/en${path}`,
      "x-default": `${BRAND.siteUrl}/en${path}`,
    },
  };
}
