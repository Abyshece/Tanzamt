import { SEASONAL, SONGS, inGenre, type Lang, type Song } from "./catalog";
import { MIN_WINDOW } from "./fit";
import { CROWDS, MOMENTS, OCCASIONS, kindOf, type Crowd, type KindKey, type Moment, type OccasionKey } from "./occasions";

export type Answers = {
  occasion: OccasionKey;
  kind?: KindKey; // e.g. the dinner at a wedding
  langs: Lang[];
  genres: string[]; // empty = all genres of the chosen languages
  moment: Moment;
  crowd: Crowd;
  artists?: string[]; // favourites, they come up more often
};

/** What this party has liked so far: genre → score, below zero after quick skips. */
export type Taste = Record<string, number>;

/** One song in a set, with the exact window to play. */
export type Cue = {
  id: string;
  title: string;
  artist: string;
  lang: Lang;
  genre: string;
  year: number;
  energy: number;
  youtube: string[];
  entry: number;
  end: number | null; // null = until the video ends
  sure: boolean;
  len: number | null; // length of the whole track, for drawing the window
  /** windows for every known version; the player picks by the real video length */
  cuts: { len: number; entry: number; end: number | null; late?: boolean }[];
};

export const SET_SIZE = 30;

// Bigger groups get shorter, punchier cuts; small groups hear more of each song.
const CROWD_ADJUST: Record<Crowd, number> = { small: 15, medium: 0, large: -10 };

/** Target energy (1–10) for slot i, continuing smoothly across "more" requests. */
export function targetEnergy(moment: Moment, slot: number) {
  const t = Math.min(slot / (SET_SIZE - 1), 1);
  switch (moment) {
    case "background":
      return 3.8 + Math.sin(slot / 3) * 0.6;
    case "warmup":
      return slot < SET_SIZE ? 4.5 + 3 * t : 7.5 + Math.sin(slot / 3) * 0.8; // then it becomes a peak
    case "peak":
      return 7.6 + Math.sin(slot / 2.5) * 0.9;
    case "bangers":
      return 8.7 + Math.sin(slot / 2) * 0.5;
    case "winddown":
      return Math.max(3.2, 7.5 - 4 * t);
  }
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function windowEnd(entry: number, exit: number | null, len: number | null, crowd: Crowd) {
  if (exit === null) return null;
  const end = Math.max(entry + MIN_WINDOW, exit + CROWD_ADJUST[crowd]);
  return len && end > len - 2 ? null : end;
}

export function toCue(s: Song, crowd: Crowd): Cue {
  const len = s.videoSec ?? s.trackSec;
  return {
    id: s.id,
    title: s.title,
    artist: s.artist,
    lang: s.lang,
    genre: s.genre,
    year: s.year,
    energy: s.energy,
    youtube: s.youtube,
    entry: s.entry,
    end: windowEnd(s.entry, s.exit, len, crowd),
    sure: s.sure,
    len,
    cuts: s.cuts.map((c) => ({ len: c.len, entry: c.entry, end: windowEnd(c.entry, c.exit, c.len, crowd), late: c.late })),
  };
}

function matches(s: Song, a: Answers) {
  // Christmas songs are for everybody, whatever the language, but only when asked for
  if (s.genre === SEASONAL) return a.genres.includes(SEASONAL);
  if (!a.langs.includes(s.lang)) {
    // English party classics count for German party genres (e.g. "Cotton Eye Joe" on the Ballermann)
    return s.lang === "en" && a.genres.some((g) => s.tags.includes(g) && ["ballermann", "apres-ski", "oktoberfest"].includes(g));
  }
  if (!a.genres.length) return true;
  return a.genres.some((g) => inGenre(s, g));
}

/** "Dreams" by three artists is one title. */
const titleKey = (s: Song) => s.title.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^\p{L}\p{N}]+/gu, "") || s.title.toLowerCase();
const TITLES = new Map(SONGS.map((s) => [s.id, titleKey(s)]));

export type SetResult = { cues: Cue[]; seed: number; offset: number; topUp: number; poolSize: number };

export function buildSet(
  a: Answers,
  { exclude = [], seed = Date.now() % 2147483647, offset = 0, count = SET_SIZE, taste = {} }: { exclude?: string[]; seed?: number; offset?: number; count?: number; taste?: Taste } = {},
): SetResult {
  const rand = mulberry32(seed + offset * 7919);
  const excluded = new Set(exclude);
  const occasion = OCCASIONS.find((o) => o.key === a.occasion);
  const christmas = kindOf(a.occasion, a.kind)?.christmas ?? 0.5;
  // "Christmas songs, start to finish": rather repeat one than play something else
  const onlyChristmas = a.genres.length === 1 && a.genres[0] === SEASONAL;

  let pool = SONGS.filter((s) => !excluded.has(s.id) && matches(s, a));
  const poolSize = pool.length;
  let topUp = 0;
  const exact = new Set(pool);
  if (pool.length < count && !onlyChristmas) {
    // not enough matching songs left: fill with the closest neighbours (same languages, any genre)
    const extra = SONGS.filter((s) => !excluded.has(s.id) && !pool.includes(s) && s.genre !== SEASONAL && a.langs.includes(s.lang));
    extra.sort((x, y) => Math.abs(x.energy - targetEnergy(a.moment, offset)) - Math.abs(y.energy - targetEnergy(a.moment, offset)));
    const add = extra.slice(0, count - pool.length);
    topUp = add.length;
    pool = pool.concat(add);
  }
  if (pool.length < count) {
    // everything was played already: allow repeats of the least recent songs
    pool = pool.concat(SONGS.filter((s) => excluded.has(s.id) && (onlyChristmas ? s.genre === SEASONAL : a.langs.includes(s.lang) && (s.genre !== SEASONAL || matches(s, a)))));
  }

  const langTotals = { de: 0, en: 0 } as Record<Lang, number>;
  for (const s of pool) langTotals[s.lang]++;
  const chosen: Song[] = [];
  const remaining = [...pool];
  const favourites = new Set(a.artists);
  const titles = new Set(exclude.map((id) => TITLES.get(id)));
  const mixesChristmas = a.genres.includes(SEASONAL) && !onlyChristmas;
  const bothLangs = a.langs.length === 2 && langTotals.de > 0 && langTotals.en > 0;

  for (let i = 0; i < count && remaining.length; i++) {
    const target = targetEnergy(a.moment, offset + i);
    const recent = chosen.slice(-6);
    const de = chosen.filter((s) => s.lang === "de").length;
    const lastTwo = chosen.slice(-2);
    const christmasShare = chosen.length ? chosen.filter((c) => c.genre === SEASONAL).length / chosen.length : 0;
    let best = -Infinity;
    let bestIdx = 0;
    remaining.forEach((s, idx) => {
      let score = -Math.abs(s.energy - target) * 1.1 + rand() * 1.4;
      score += Math.min(s.pop ?? 50, 70) * 0.018; // well-known songs first; above 70 all are hits, so sets stay varied
      if (titles.has(TITLES.get(s.id))) score -= 8; // another version of a song that already played
      if (occasion?.tag && s.tags.includes(occasion.tag)) score += 1.2;
      if (favourites.has(s.artist)) score += 3;
      score += Math.max(-4, Math.min(2, taste[s.genre] ?? 0));
      if (mixesChristmas) {
        // spread the Christmas songs out evenly
        score += (s.genre === SEASONAL ? 1 : -1) * (christmas - christmasShare) * 6;
      }
      if (recent.some((r) => r.artist === s.artist)) score -= 6;
      if (s.genre === SEASONAL && a.langs.length === 1 && s.lang === a.langs[0]) score += 2;
      if (lastTwo.length === 2 && lastTwo.every((r) => r.genre === s.genre)) score -= 0.8;
      if (!s.sure) score -= 0.3;
      if (!exact.has(s)) score -= 4; // what was asked for comes first, fillers after
      if (bothLangs) {
        // keep German and English roughly alternating
        const deShare = chosen.length ? de / chosen.length : 0.5;
        if (s.lang === "de") score += (0.5 - deShare) * 2.5;
        else score -= (0.5 - deShare) * 2.5;
      }
      if (score > best) {
        best = score;
        bestIdx = idx;
      }
    });
    const next = remaining.splice(bestIdx, 1)[0];
    chosen.push(next);
    titles.add(TITLES.get(next.id));
  }

  return { cues: chosen.map((s) => toCue(s, a.crowd)), seed, offset: offset + chosen.length, topUp, poolSize };
}

/** Validates untrusted input from the client. Returns null if invalid. */
export function parseAnswers(x: unknown): Answers | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const langs = Array.isArray(o.langs) ? o.langs.filter((l): l is Lang => l === "de" || l === "en") : [];
  const genres = Array.isArray(o.genres) ? o.genres.filter((g): g is string => typeof g === "string").slice(0, 20) : [];
  const moment = MOMENTS.includes(o.moment as Moment) ? (o.moment as Moment) : null;
  const crowd = CROWDS.includes(o.crowd as Crowd) ? (o.crowd as Crowd) : null;
  const occasion = OCCASIONS.some((oc) => oc.key === o.occasion) ? (o.occasion as OccasionKey) : "party";
  const kind = kindOf(occasion, o.kind as KindKey)?.key;
  const artists = Array.isArray(o.artists) ? o.artists.filter((x): x is string => typeof x === "string").slice(0, 20) : [];
  if (!langs.length || !moment || !crowd) return null;
  return { occasion, kind, langs: [...new Set(langs)], genres, moment, crowd, artists };
}

export function parseTaste(x: unknown): Taste {
  if (!x || typeof x !== "object") return {};
  return Object.fromEntries(Object.entries(x).filter((e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1])).slice(0, 30));
}

/** Finds songs by title or artist, best matches first. */
export function searchSongs(query: string, crowd: Crowd = "medium", limit = 12): Cue[] {
  const plain = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’!?.,()]/g, "").replace(/ß/g, "ss");
  const words = plain(query).split(/\s+/).filter(Boolean).slice(0, 8);
  if (!words.length) return [];
  return SONGS.map((s) => {
    const title = plain(s.title);
    const all = `${title} ${plain(s.artist)}`;
    if (!words.every((w) => all.includes(w))) return null;
    return { s, rank: (title.startsWith(words[0]) ? 0 : 2) + (all.split(/\s+/).some((x) => x.startsWith(words[0])) ? 0 : 1) - (s.pop ?? 50) / 200 };
  })
    .filter((x) => !!x)
    .sort((x, y) => x.rank - y.rank)
    .slice(0, limit)
    .map(({ s }) => toCue(s, crowd));
}
