import { SONGS, inGenre, type Lang, type Song } from "./catalog";
import { MIN_WINDOW } from "./fit";
import { OCCASIONS, type Crowd, type Moment, type OccasionKey } from "./occasions";

export type Answers = {
  occasion: OccasionKey;
  langs: Lang[];
  genres: string[]; // empty = all genres of the chosen languages
  moment: Moment;
  crowd: Crowd;
};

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
  if (!a.langs.includes(s.lang)) {
    // English party classics count for German party genres (e.g. "Cotton Eye Joe" on the Ballermann)
    return s.lang === "en" && a.genres.some((g) => s.tags.includes(g) && ["ballermann", "apres-ski", "oktoberfest"].includes(g));
  }
  if (!a.genres.length) return true;
  return a.genres.some((g) => inGenre(s, g));
}

export type SetResult = { cues: Cue[]; seed: number; offset: number; topUp: number; poolSize: number };

export function buildSet(
  a: Answers,
  { exclude = [], seed = Date.now() % 2147483647, offset = 0, count = SET_SIZE }: { exclude?: string[]; seed?: number; offset?: number; count?: number } = {},
): SetResult {
  const rand = mulberry32(seed + offset * 7919);
  const excluded = new Set(exclude);
  const occasion = OCCASIONS.find((o) => o.key === a.occasion);

  let pool = SONGS.filter((s) => !excluded.has(s.id) && matches(s, a));
  const poolSize = pool.length;
  let topUp = 0;
  const exact = new Set(pool);
  if (pool.length < count) {
    // not enough matching songs left: fill with the closest neighbours (same languages, any genre)
    const extra = SONGS.filter((s) => !excluded.has(s.id) && !pool.includes(s) && a.langs.includes(s.lang));
    extra.sort((x, y) => Math.abs(x.energy - targetEnergy(a.moment, offset)) - Math.abs(y.energy - targetEnergy(a.moment, offset)));
    const add = extra.slice(0, count - pool.length);
    topUp = add.length;
    pool = pool.concat(add);
  }
  if (pool.length < count) {
    // everything was played already: allow repeats of the least recent songs
    pool = pool.concat(SONGS.filter((s) => a.langs.includes(s.lang) && excluded.has(s.id)));
  }

  const langTotals = { de: 0, en: 0 } as Record<Lang, number>;
  for (const s of pool) langTotals[s.lang]++;
  const chosen: Song[] = [];
  const remaining = [...pool];
  const bothLangs = a.langs.length === 2 && langTotals.de > 0 && langTotals.en > 0;

  for (let i = 0; i < count && remaining.length; i++) {
    const target = targetEnergy(a.moment, offset + i);
    const recent = chosen.slice(-6);
    const de = chosen.filter((s) => s.lang === "de").length;
    let best = -Infinity;
    let bestIdx = 0;
    remaining.forEach((s, idx) => {
      let score = -Math.abs(s.energy - target) * 1.1 + rand() * 1.4;
      if (occasion?.tag && s.tags.includes(occasion.tag)) score += 1.2;
      if (recent.some((r) => r.artist === s.artist)) score -= 6;
      if (chosen.slice(-2).every((r) => r.genre === s.genre) && chosen.length >= 2) score -= 0.8;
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
    chosen.push(remaining.splice(bestIdx, 1)[0]);
  }

  return { cues: chosen.map((s) => toCue(s, a.crowd)), seed, offset: offset + chosen.length, topUp, poolSize };
}

/** Validates untrusted input from the client. Returns null if invalid. */
export function parseAnswers(x: unknown): Answers | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const langs = Array.isArray(o.langs) ? o.langs.filter((l): l is Lang => l === "de" || l === "en") : [];
  const genres = Array.isArray(o.genres) ? o.genres.filter((g): g is string => typeof g === "string").slice(0, 20) : [];
  const moment = ["warmup", "peak", "bangers", "winddown"].includes(o.moment as string) ? (o.moment as Moment) : null;
  const crowd = ["small", "medium", "large"].includes(o.crowd as string) ? (o.crowd as Crowd) : null;
  const occasion = OCCASIONS.some((oc) => oc.key === o.occasion) ? (o.occasion as OccasionKey) : "party";
  if (!langs.length || !moment || !crowd) return null;
  return { occasion, langs: [...new Set(langs)], genres, moment, crowd };
}
