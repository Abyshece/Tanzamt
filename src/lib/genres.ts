// Client-safe constants. The song list itself (catalog.ts) stays on the server.

export type Lang = "de" | "en";
export const LANGS: Lang[] = ["de", "en"];

export type GenreKey =
  | "schlager" | "ballermann" | "apres-ski" | "karneval" | "oktoberfest"
  | "deutschrap" | "deutschpop" | "deutschrock" | "ndw"
  | "pop" | "hiphop" | "edm" | "throwback" | "rock" | "love"
  | "christmas";

export const GENRES: Record<Lang, GenreKey[]> = {
  de: ["deutschpop", "deutschrap", "ndw", "deutschrock", "ballermann", "schlager", "apres-ski", "oktoberfest", "karneval", "christmas"],
  en: ["pop", "hiphop", "edm", "throwback", "rock", "love", "christmas"],
};

/** Only played when somebody asks for them. */
export const SEASONAL = "christmas";

/** Below this, the wizard says "few songs" and there is no public song list page. */
export const MIN_GENRE_SONGS = 5;

export function fmtTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
