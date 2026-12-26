#!/usr/bin/env node
// Looks for official YouTube videos of songs, without an API key.
//
//   NODE_USE_ENV_PROXY=1 node scripts/find-videos.mjs channels songs.txt found.json
//   NODE_USE_ENV_PROXY=1 node scripts/find-videos.mjs ids songs.txt found.json
//
// channels: lines of "title|artist". Looks through the most popular and the latest videos
//           of the artists' official channels (from Wikidata).
// ids:      lines of "title|artist|id|id…" collected by hand.
//
// An ID is only kept if YouTube's oEmbed endpoint confirms the title and the artist or
// channel. found.json lists them with title and channel: look through it before copying
// IDs to data/youtube-overrides.json. "other" marks live versions, remixes and the like.
import fs from "node:fs";

const [source, input, output] = process.argv.slice(2);
const UA = { "User-Agent": "party-playlist-catalog/0.1" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) =>
  s
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/ø/g, "o")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/&/g, " and ")
    .replace(/['’`´.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

async function getJSON(url) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) }).catch(() => null);
    if (r?.ok) return r.json().catch(() => null);
    if (r && r.status < 500 && r.status !== 429) return null;
    await sleep(3000 * (i + 1));
  }
  return null;
}
async function pool(items, n, fn) {
  const todo = [...items];
  await Promise.all(Array.from({ length: n }, async () => { while (todo.length) await fn(todo.shift()); }));
}

const songs = fs.readFileSync(input, "utf8").split("\n").filter((l) => l.includes("|"))
  .map((l) => { const [title, artist] = l.split("|"); return { key: `${title}|${artist}`, title, artist }; });
const found = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, "utf8")) : {};
const names = (a) => [...new Set([a, ...a.split(/ & | feat\.? |, | x /i)])];

// not the normal recording
const OTHER = /instrumental|karaoke|cover|remix|tribute|reaction|choreograph|acoustic|akustik|unplugged|\blive\b|sped|slowed|1 hour|teaser|making of|behind the|parody/i;
const seen = new Map();
async function check(song, id) {
  if (!seen.has(id)) {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}`, { headers: UA }).catch(() => null);
    seen.set(id, r?.ok ? await r.json().catch(() => null) : null);
  }
  const o = seen.get(id);
  if (!o?.title || !o.author_name) return;
  const y = ` ${norm(o.title.replace(/[()[\]]/g, " "))} `;
  const words = norm(song.title).split(" ");
  if (words.filter((w) => y.includes(` ${w} `)).length / words.length < 0.7) return;
  const who = y + norm(o.author_name).replace(/ /g, "") + " " + norm(o.author_name);
  if (!names(song.artist).some((n) => who.includes(norm(n)) || who.includes(norm(n).replace(/ /g, "")))) return;
  const other = OTHER.test(o.title.replace(new RegExp(song.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), ""));
  const list = (found[song.key] ??= []);
  if (!list.some((x) => x.id === id)) list.push({ id, title: o.title, channel: o.author_name, other });
}

if (source === "channels") {
  // The artists' official channels (Wikidata P2397) and YouTube's public feeds of them:
  // the 15 most popular videos (UULP), the latest videos (UULF)
  const all = [...new Set(songs.flatMap((s) => names(s.artist)))];
  const chunks = Array.from({ length: Math.ceil(all.length / 60) }, (_, i) => all.slice(i * 60, i * 60 + 60));
  const channels = new Map();
  if (!fs.existsSync(output.replace(".json", "-all.json"))) await pool(chunks, 3, async (c) => {
    const values = c.flatMap((n) => ["en", "de", "mul"].map((l) => `"${n.replace(/"/g, '\\"')}"@${l}`)).join(" ");
    const q = `SELECT DISTINCT ?name ?c WHERE { VALUES ?name { ${values} } ?p rdfs:label ?name ; wdt:P2397 ?c . }`;
    const r = await getJSON("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q));
    for (const b of r?.results?.bindings ?? []) channels.set(b.c.value, b.name.value);
  });
  const plain = (t) => t.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  const listFile = output.replace(".json", "-all.json"); // delete it to load the channels again
  const videos = fs.existsSync(listFile) ? JSON.parse(fs.readFileSync(listFile, "utf8")) : [];
  if (!videos.length) await pool([...channels].flatMap(([c, name]) => ["UULP", "UULF"].map((k) => ({ name, list: k + c.slice(2) }))), 4, async ({ name, list }) => {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${list}`, { headers: UA }).catch(() => null);
    if (!r?.ok) return;
    for (const m of (await r.text()).matchAll(/<yt:videoId>(.*?)<\/yt:videoId>[\s\S]*?<media:title>(.*?)<\/media:title>[\s\S]*?views="(\d+)"/g))
      videos.push({ name, id: m[1], title: plain(m[2]), views: Number(m[3]) });
  });
  console.log(`${channels.size} channels, ${videos.length} videos`);
  fs.writeFileSync(listFile, JSON.stringify(videos));
  await pool(songs, 8, async (s) => {
    const who = names(s.artist);
    for (const v of videos) if (who.includes(v.name) && ` ${norm(v.title.replace(/[()[\]]/g, " "))} `.includes(` ${norm(s.title)} `)) await check(s, v.id);
  });
} else if (source === "ids") {
  await pool(fs.readFileSync(input, "utf8").split("\n").filter((l) => l.includes("|")), 8, async (l) => {
    const [title, artist, ...ids] = l.split("|");
    for (const id of ids) await check({ key: `${title}|${artist}`, title, artist }, id.trim());
  });
} else {
  console.error("Say where to look: channels or ids");
  process.exit(1);
}
fs.writeFileSync(output, JSON.stringify(found, null, 1) + "\n");
console.log(`${source}: ${Object.keys(found).length} of ${songs.length} songs found`);
