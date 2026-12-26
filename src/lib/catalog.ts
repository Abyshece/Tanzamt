import songsJson from "@/data/songs.json";
import { GENRES, LANGS, MIN_GENRE_SONGS, type Lang } from "./genres";

export * from "./genres";

export type Song = {
  id: string;
  title: string;
  artist: string;
  lang: Lang;
  genre: string;
  year: number;
  energy: number; // 1 (calm) … 10 (banger)
  tags: string[];
  youtube: string[]; // first is preferred, the rest are fallbacks
  trackSec: number | null;
  videoSec: number | null;
  entry: number; // seconds: where the chorus starts
  exit: number | null; // seconds: where we cut out; null = play to the end
  sure: boolean; // entry/exit were timed on a version as long as the video
  cuts: { len: number; entry: number; exit: number | null; late?: boolean }[]; // one per known version length
  pop?: number; // 0–100: how well known it is among songs of its language and decade
};

export const SONGS = songsJson as Song[];

/** A song belongs to a genre if it is its main genre or carries the genre as a tag. */
export function inGenre(s: Song, g: string) {
  return s.genre === g || s.tags.includes(g);
}

export function genreCounts() {
  const out: Record<Lang, Record<string, number>> = { de: {}, en: {} };
  for (const lang of LANGS)
    for (const g of GENRES[lang]) out[lang][g] = SONGS.filter((s) => s.lang === lang && inGenre(s, g)).length;
  // party crowds sing along to English Ballermann/Après-Ski classics too
  for (const g of ["ballermann", "apres-ski", "oktoberfest"])
    out.de[g] += SONGS.filter((s) => s.lang === "en" && s.tags.includes(g)).length;
  return out;
}

/** Every artist with songs in the library, those with the most songs first. */
export function artists() {
  const n = new Map<string, number>();
  for (const s of SONGS) n.set(s.artist, (n.get(s.artist) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name);
}

export function songById(id: string) {
  return SONGS.find((s) => s.id === id);
}

/** The songs of a genre, the best known first. */
export function songsIn(lang: Lang, genre: string) {
  return SONGS.filter((s) => s.lang === lang && inGenre(s, genre)).sort((a, b) => (b.pop ?? 50) - (a.pop ?? 50) || a.title.localeCompare(b.title));
}

/** Genres with enough songs to deserve a public list page. */
export function listedGenres(lang: Lang) {
  return GENRES[lang].filter((g) => songsIn(lang, g).length >= MIN_GENRE_SONGS);
}
