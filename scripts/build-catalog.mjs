#!/usr/bin/env node
// Builds src/data/songs.json from data/seed.tsv.
//
//   1. YouTube video IDs: Wikidata (property P1651), then data/youtube-overrides.json.
//      Every ID is checked with YouTube's public oEmbed endpoint, which fails for
//      removed, private or non-embeddable videos. Wikidata also lists other artists'
//      versions of a song, so its videos must name the artist too.
//   2. IN / OUT points: synced (time-stamped) lyrics from LRCLIB. Lines that repeat
//      mark the chorus; the set starts at the first chorus and ends after a later one.
//      LRCLIB has several versions of most songs (album, radio edit, music video). All
//      their cuts are kept; the player uses the one that matches the video's length.
//      Lyrics are analysed in memory; only time stamps and hashes are cached.
//   3. How well known a song is, from data/popularity.json (0–100, optional).
//
// Run: NODE_USE_ENV_PROXY=1 node scripts/build-catalog.mjs   (results cached in data/.cache)

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = path.resolve(import.meta.dirname, "..");
const CACHE = path.join(ROOT, "data/.cache");
fs.mkdirSync(CACHE, { recursive: true });
const UA = { "User-Agent": "party-playlist-catalog/0.1" };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const slug = (s) => norm(s).replace(/ /g, "-");

async function cached(name, fn) {
  const f = path.join(CACHE, name.replace(/[^a-z0-9._-]+/gi, "_").slice(0, 150) + ".json");
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  const v = await fn();
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}

async function getJSON(url, { tries = 4 } = {}) {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, { headers: UA });
    if (r.status === 429 || r.status >= 500) {
      await sleep(Number(r.headers.get("retry-after")) * 1000 || 2000 * (i + 1));
      continue;
    }
    if (!r.ok) return { __status: r.status };
    return r.json();
  }
  return { __status: 429 };
}

// ---------- 1. seed ----------
const seed = fs
  .readFileSync(path.join(ROOT, "data/seed.tsv"), "utf8")
  .split("\n")
  .filter((l) => l.trim() && !l.startsWith("#"))
  .map((l) => {
    const [title, artist, lang, genre, year, energy, extra = ""] = l.split("\t");
    return {
      id: slug(`${title} ${artist.split(/ & | feat\.? /i)[0]}`),
      title,
      artist,
      lang,
      genre,
      year: Number(year),
      energy: Number(energy),
      tags: extra.split(",").map((t) => t.trim()).filter(Boolean),
    };
  });

// ---------- 2. Wikidata ----------
const artistNames = [...new Set(seed.flatMap((s) => [s.artist, ...s.artist.split(/ & /)]))];
async function wikidataIds() {
  const out = [];
  for (let i = 0; i < artistNames.length; i += 40) {
    const chunk = artistNames.slice(i, i + 40);
    const values = chunk
      .map((n) => n.replace(/["\\]/g, "\\$&")) // quotes, and the backslash in "Axwell /\\ Ingrosso"
      .flatMap((n) => [`"${n}"@en`, `"${n}"@de`])
      .join(" ");
    const q = `SELECT ?name ?songLabel ?yt WHERE {
      VALUES ?name { ${values} }
      ?perf rdfs:label ?name .
      ?song wdt:P175 ?perf ; wdt:P1651 ?yt ; rdfs:label ?songLabel .
      FILTER(LANG(?songLabel) IN ("en","de"))
    }`;
    const res = await cached(`wd-${i}-${chunk.length}`, async () => {
      const r = await getJSON("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q));
      if (r.__status) throw new Error("Wikidata is busy. Run the script again in a while."); // must not be cached
      return r;
    });
    for (const b of res?.results?.bindings ?? [])
      out.push({ artist: b.name.value, title: b.songLabel.value, yt: b.yt.value });
    await sleep(1200);
  }
  return out;
}

// ---------- 3. oEmbed check ----------
async function oembed(id) {
  return cached(`oe-${id}`, async () => {
    const j = await getJSON(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}`,
    );
    // "too many requests" says nothing about the video, so it must not be cached
    if (j.__status === 429 || j.__status >= 500) throw new Error("YouTube is busy. Run the script again in a while.");
    if (j.__status) return { ok: false, status: j.__status };
    return { ok: true, title: j.title, author: j.author_name };
  });
}

function titleMatches(song, ytTitle) {
  const own = norm(song.title);
  const t = own.split(" ").filter((w) => w.length > 2);
  const y = norm(ytTitle.replace(/[()[\]]/g, " ")); // the song's name can be in brackets
  const together = (x) => x.replace(/ /g, ""); // Y.M.C.A. is also written YMCA
  if (!t.length) return ` ${y} `.includes(` ${own} `) || (together(own).length > 2 && together(y).includes(together(own)));
  const hit = t.filter((w) => y.includes(w)).length;
  return hit / t.length >= 0.6;
}
/** The artist (or one of them) is named in the video's title or channel. */
function artistMatches(song, o) {
  const flat = (x) => norm(x.replace(/[()[\]]/g, " ").replace(/[$]/g, "s")).replace(/ /g, "").replace(/^the/, "");
  const y = flat(`x ${o.title} ${o.author}`);
  return song.artist.split(/ & |, | feat\.? | x /i).some((a) => flat(a) && y.includes(flat(a)));
}
/** Instrumentals, remixes and the like: only used when a song has no normal version. */
const isOtherVersion = (ytTitle) => /instrumental|karaoke|remix|choreograph|b-side|acoustic|\blive\b/i.test(ytTitle);

// ---------- 4. LRCLIB + chorus detection ----------
// Lyric lines are only needed to see which ones repeat, so each line is reduced to its
// time stamp, a hash, its length and "contains the song title" before anything is cached.
const parseLrc = (lrc, title) =>
  lrc
    .split("\n")
    .map((l) => l.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/))
    .filter(Boolean)
    .map((m) => {
      const x = norm(m[3]);
      return {
        t: Number(m[1]) * 60 + Number(m[2]),
        h: x ? crypto.createHash("sha1").update(x).digest("hex").slice(0, 10) : "",
        n: x.length,
        k: !!title && x.includes(title), // the title is sung in this line
      };
    });

/** Every synced version LRCLIB has of a song: album track, radio edit, music video … */
async function lyricVersions(song) {
  return cached(`lrct-${song.id}`, async () => {
    const a = song.artist.split(/ & |, /)[0];
    const plain = song.title.replace(/\(.*?\)/g, "").trim() || song.title;
    // an answer lost to the request limit must not be cached as "no timing known"
    const ask = async (path) => {
      const r = await getJSON("https://lrclib.net/api/" + path);
      if (r.__status === 429 || r.__status >= 500) throw new Error("LRCLIB is busy");
      return r;
    };
    const found = new Map();
    const add = (list) => {
      for (const x of Array.isArray(list) ? list : [])
        if (x.syncedLyrics && titleMatches(song, x.trackName) && norm(x.artistName).includes(norm(a).split(" ").at(-1))) found.set(x.id, x);
    };
    add(await ask(`search?q=${encodeURIComponent(`${plain} ${a}`)}`));
    if (found.size < 3) add(await ask(`search?track_name=${encodeURIComponent(plain)}&artist_name=${encodeURIComponent(a)}`));
    await sleep(150);
    return [...found.values()].map((x) => ({ duration: x.duration, lines: parseLrc(x.syncedLyrics, norm(song.title)) }));
  });
}

const MATCH_SEC = 3; // a version this close in length is the same edit
/** Picks the video and lyric version that belong together. */
function pairUp(ids, versions) {
  let best = null;
  for (const id of ids) {
    const d = durations[id];
    if (!d) continue;
    for (const v of versions) {
      const diff = Math.abs(v.duration - d);
      if (!best || diff < best.diff) best = { id, v, diff };
    }
  }
  if (best && best.diff <= MATCH_SEC) return { id: best.id, lrc: best.v, status: "matched" };
  const id = ids.find((x) => durations[x]) ?? ids[0];
  return { id, lrc: versions[0] ?? null, status: durations[id] ? "mismatch" : "unmeasured" };
}

function findCut(lrc) {
  const duration = Math.round(lrc.duration);
  const lines = lrc.lines;
  const count = new Map();
  for (const l of lines) if (l.n >= 8) count.set(l.h, (count.get(l.h) ?? 0) + 1);
  const rep = (l) => (count.get(l.h) ?? 0) >= 2;

  // runs of repeated lines (allow one non-repeating line inside a run)
  const blocks = [];
  let cur = null;
  lines.forEach((l, i) => {
    if (!l.h) return; // instrumental gap marker
    const r = rep(l);
    if (r) {
      if (!cur) cur = { start: i, end: i, gap: 0 };
      else cur.end = i;
      cur.gap = 0;
    } else if (cur && cur.gap === 0 && i + 1 < lines.length && rep(lines[i + 1])) {
      cur.gap = 1;
    } else if (cur) {
      blocks.push(cur);
      cur = null;
    }
  });
  if (cur) blocks.push(cur);
  const real = blocks
    .filter((b) => b.end - b.start >= 1)
    .map((b) => ({
      ...b,
      t0: lines[b.start].t,
      t1: lines[b.end + 1]?.t ?? lines[b.end].t + 4,
      set: new Set(lines.slice(b.start, b.end + 1).map((l) => l.h)),
      titled: lines.slice(b.start, b.end + 1).some((l) => l.k),
    }));
  if (!real.length) return null;

  // group similar blocks; the chorus is the group that repeats most
  const groups = [];
  for (const b of real) {
    const g = groups.find((g) => {
      const inter = [...b.set].filter((x) => g.set.has(x)).length;
      return inter / Math.min(b.set.size, g.set.size) >= 0.5;
    });
    if (g) g.items.push(b);
    else groups.push({ set: b.set, items: [b] });
  }
  // choruses usually contain the title
  const score = (g) => g.items.length * g.set.size * (g.items.some((b) => b.titled) ? 1.8 : 1);
  const repeating = groups.filter((g) => g.items.length >= 2);
  if (!repeating.length) return null;
  const best = Math.max(...repeating.map(score));
  // among strong candidates, the one that shows up first is the chorus (bridges and outros come late)
  const start = (g) => (g.items.find((b) => b.t0 >= 8) ?? g.items[0]).t0;
  const early = (g) => start(g) <= duration * 0.42;
  const pick = (gs, min) => gs.filter((g) => score(g) >= best * min).sort((a, b) => start(a) - start(b))[0];
  // a first chorus in the second half of a song is suspicious: look for a weaker but earlier one
  let chorus = pick(repeating, 0.6);
  if (!early(chorus)) chorus = pick(repeating.filter(early), 0.2) ?? chorus;

  const first = chorus.items.find((b) => b.t0 >= 8) ?? chorus.items[0];
  const entry = Math.max(0, Math.round(first.t0 - 1));
  if (entry > duration - 30) return null; // time stamps don't fit this length
  // end after a chorus that finishes 35–85 s in; otherwise ~65 s, snapped to a line start
  let exit = null;
  for (const b of chorus.items) {
    const e = Math.round(b.t1 + 1);
    if (e >= entry + 35 && e <= entry + 85) { exit = e; break; }
  }
  if (exit === null) {
    const target = entry + 65;
    const line = lines.find((l) => l.t >= target - 3 && l.t <= target + 10);
    exit = Math.round(line ? line.t : target);
  }
  exit = Math.min(exit, duration - 2);
  return { entry, exit: exit >= duration - 6 ? null : exit, duration, late: !early(chorus) };
}

// ---------- run ----------
const durations = fs.existsSync(path.join(ROOT, "data/youtube-durations.json"))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, "data/youtube-durations.json"), "utf8"))
  : {};
const tally = { matched: 0, mismatch: 0, unmeasured: 0 };
const titleCheck = { inWindow: 0, missed: [] };
const overrides = fs.existsSync(path.join(ROOT, "data/youtube-overrides.json"))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, "data/youtube-overrides.json"), "utf8"))
  : {};

const popularity = fs.existsSync(path.join(ROOT, "data/popularity.json"))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, "data/popularity.json"), "utf8"))
  : {};

const wd = await wikidataIds();
console.log(`Wikidata returned ${wd.length} song→video links for ${artistNames.length} artist names`);

/** Runs `fn` for every item, `n` at a time. */
async function each(items, n, fn) {
  const todo = [...items];
  await Promise.all(Array.from({ length: n }, async () => { while (todo.length) await fn(todo.shift()); }));
}
const chosen = (s) => (overrides[s.id] ? [].concat(overrides[s.id]) : []);
const candidates = (s) => [
  ...new Set([
    ...chosen(s),
    // with two videos picked by hand there is a fallback already
    ...(chosen(s).length > 1 ? [] : wd.filter((w) => s.artist.includes(w.artist) && norm(w.title) === norm(s.title)).map((w) => w.yt)),
  ]),
];
// Ask ahead for what isn't cached yet. LRCLIB refuses more than about two requests at a time.
let busy = 0;
await each(seed.flatMap(candidates), 6, oembed);
await each(seed.filter((s) => candidates(s).length), 2, (s) => lyricVersions(s).catch(() => busy++));

const out = [];
const missing = [];
for (const s of seed) {
  const found = [];
  for (const id of candidates(s)) {
    const o = await oembed(id);
    if (o.ok && titleMatches(s, o.title) && (chosen(s).includes(id) || artistMatches(s, o))) found.push({ id, other: isOtherVersion(o.title) }); // never trust an ID whose YouTube title doesn't match
  }
  const normal = found.filter((f) => !f.other);
  const ids = (normal.length ? normal : found).map((f) => f.id);
  if (!ids.length) {
    missing.push(s);
    continue;
  }
  const versions = await lyricVersions(s).catch(() => []);
  const pair = pairUp(ids, versions);
  const cut = pair.lrc ? findCut(pair.lrc) : null;
  // one cut per distinct length; the player picks by the real video length at load time
  const cuts = [];
  for (const v of versions) {
    const c = findCut(v);
    if (c && !cuts.some((x) => Math.abs(x.len - c.duration) <= 1)) cuts.push({ len: c.duration, entry: c.entry, exit: c.exit, ...(c.late ? { late: true } : {}) });
  }
  cuts.sort((x, y) => x.len - y.len);
  tally[pair.status]++;
  if (cut && pair.lrc.lines.some((l) => l.k)) {
    const hit = pair.lrc.lines.some((l) => l.k && l.t >= cut.entry - 1 && l.t <= (cut.exit ?? cut.duration));
    if (hit) titleCheck.inWindow++;
    else titleCheck.missed.push(s.title);
  }
  out.push({
    ...s,
    youtube: [pair.id, ...ids.filter((x) => x !== pair.id)],
    trackSec: pair.lrc ? Math.round(pair.lrc.duration) : null,
    videoSec: durations[pair.id] ?? null,
    entry: cut ? cut.entry : 45,
    exit: cut ? cut.exit : 105,
    sure: !!cut && !cut.late && pair.status === "matched",
    cuts,
    ...(popularity[s.id] === undefined ? {} : { pop: popularity[s.id] }),
  });
}
console.log("lyric timing vs. video length:", tally);
console.log(`title is sung inside the window: ${titleCheck.inWindow}, not: ${titleCheck.missed.length} (${titleCheck.missed.join("; ")})`);

if (busy) console.log(`LRCLIB was too busy for ${busy} songs. Run the script again to time them.`);
fs.writeFileSync(path.join(ROOT, "src/data/songs.json"), "[\n" + out.map((s) => JSON.stringify(s)).join(",\n") + "\n]\n");
fs.writeFileSync(
  path.join(CACHE, "missing.tsv"),
  missing.map((s) => [s.id, s.title, s.artist].join("\t")).join("\n") + "\n",
);
console.log(
  `src/data/songs.json: ${out.length} songs (${out.filter((s) => s.sure).length} timed to their video). ` +
    `No embeddable video found for ${missing.length} (see data/.cache/missing.tsv).`,
);
