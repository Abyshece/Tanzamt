import de from "./de";
import en from "./en";
import type { Lang } from "@/lib/catalog";

export type { Dict } from "./de";
const dicts = { de, en };

export function isLang(x: string): x is Lang {
  return x === "de" || x === "en";
}
export function getDictionary(lang: Lang) {
  return dicts[lang];
}
