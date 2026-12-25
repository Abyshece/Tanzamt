#!/usr/bin/env node
// Optional: measures video lengths by loading each catalogue video once in a headless
// YouTube player, and saves them to data/youtube-durations.json. The app doesn't need
// this (the player checks the length itself); it only makes the song list pages and the
// default cuts more accurate.
//
// YouTube starts refusing automated players after roughly 100-150 videos. The script
// stops when that happens. A refusal here does NOT mean the video is unavailable. The
// YouTube Data API (videos.list, part=contentDetails) is the better source once you have
// a key.
//
// Run: node scripts/probe-videos.mjs   (needs Playwright + Chromium)
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
// Playwright is resolved like require() so a globally installed copy works too
const { chromium } = createRequire(import.meta.url)("playwright");

const ROOT = path.resolve(import.meta.dirname, "..");
const songs = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/songs.json"), "utf8"));
const ids = [...new Set(songs.flatMap((s) => s.youtube))];
const outDur = path.join(ROOT, "data/youtube-durations.json");
const durations = fs.existsSync(outDur) ? JSON.parse(fs.readFileSync(outDur, "utf8")) : {};
const todo = ids.filter((id) => !(id in durations));

const page = `<!doctype html><div id="p"></div><script>
window.results = {};
function onYouTubeIframeAPIReady() {
  window.player = new YT.Player("p", { width: 320, height: 180, host: "https://www.youtube-nocookie.com",
    playerVars: { autoplay: 0, controls: 0, playsinline: 1, mute: 1 },
    events: { onReady: () => (window.ready = true),
      onStateChange: (e) => { if (e.data === 1 && window.cur) { window.results[window.cur] = { ok: true, dur: Math.round(window.player.getDuration()) }; } },
      onError: (e) => { if (window.cur) window.results[window.cur] = { ok: false, error: e.data }; } } });
}
</script><script src="https://www.youtube.com/iframe_api"></script>`;
const server = http.createServer((_, res) => { res.setHeader("content-type", "text/html"); res.end(page); }).listen(0);
const port = server.address().port;

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const p = await browser.newPage();
await p.goto(`http://localhost:${port}/`);
await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
let n = 0;
let refusedInARow = 0;
for (const id of todo) {
  await p.evaluate((id) => { window.cur = id; window.player.mute(); window.player.loadVideoById(id); }, id);
  const r = await p
    .waitForFunction((id) => window.results[id], id, { timeout: 25000 })
    .then((h) => h.jsonValue())
    .catch(() => ({ ok: false }));
  if (r.ok && r.dur > 0) durations[id] = r.dur;
  refusedInARow = r.ok ? 0 : refusedInARow + 1;
  if (++n % 20 === 0) console.log(`${n}/${todo.length}`);
  if (refusedInARow >= 6) {
    console.log("YouTube is refusing the automated player; stopping here.");
    break;
  }
}
fs.writeFileSync(outDur, JSON.stringify(durations, null, 1) + "\n");
await browser.close();
server.close();
console.log(`${Object.keys(durations).length} of ${ids.length} video lengths known`);
