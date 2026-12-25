#!/usr/bin/env node
// Drives the real UI in Chromium against a simulated YouTube player that runs 5x faster.
// Checks the things a party would notice: silence, two songs at once, getting stuck.
//
// Run: npm run build && npx next start -p 3210 &   then   node tests/engine.mjs [playback|broken|start|wifi|iphone]
import fs from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:3210";
const durations = JSON.parse(fs.readFileSync(new URL("../data/youtube-durations.json", import.meta.url), "utf8"));

const stub = `(() => {
  const SPEED = 5, DUR = ${JSON.stringify(durations)};
  window.__bad = new Set(); window.__hang = new Set(); window.__decks = []; window.__blockAll = !!window.__startBlocked;
  class Player {
    constructor(el, o) {
      this.o = o; this.vol = 100; this.m = false; this.st = -1; this.t = 0; this.at = 0; this.id = null;
      const f = document.createElement("div"); f.textContent = "stub"; el.replaceWith(f); this.el = f;
      window.__decks.push(this); setTimeout(() => o.events.onReady(), 50);
    }
    set(s) { if (this.st === 1 && s !== 1) this.t = this.getCurrentTime(); if (s === 1 && this.st !== 1) this.at = performance.now(); this.st = s; setTimeout(() => this.o.events.onStateChange({ data: s }), 0); }
    loadVideoById({ videoId, startSeconds }) {
      this.set(3); this.id = videoId; this.t = startSeconds; clearTimeout(this.lt); clearTimeout(this.et);
      if (window.__hang.has(videoId)) return;
      this.lt = setTimeout(() => { if (window.__blockAll || window.__bad.has(videoId)) { this.st = -1; return this.o.events.onError({ data: 150 }); } this.set(1); }, 150);
    }
    playVideo() { if (this.id && this.st !== 1) this.set(1); }
    pauseVideo() { if (this.st === 1 || this.st === 3) this.set(2); }
    seekTo(s) { this.t = s; this.at = performance.now(); }
    mute() { this.m = true; } unMute() { this.m = false; } isMuted() { return this.m; }
    setVolume(v) { this.vol = v; } getVolume() { return this.vol; }
    stall() { this.t = this.getCurrentTime(); this.st = 3; clearTimeout(this.lt); }
    getCurrentTime() { return this.st === 1 ? this.t + ((performance.now() - this.at) / 1000) * SPEED : this.t; }
    getDuration() { return this.id && this.st !== 3 ? DUR[this.id] ?? 240 : 0; }
    destroy() { this.st = -1; this.el.remove(); window.__decks = window.__decks.filter((d) => d !== this); }
  }
  window.YT = { Player }; setTimeout(() => window.onYouTubeIframeAPIReady(), 20);
  // sample what comes out of the speakers
  window.__log = [];
  setInterval(() => window.__log.push({ t: performance.now(), v: window.__decks.map((d) => (d.st === 1 && !d.m ? d.vol : 0)) }), 20);
})();`;

const scenarios = {};
const browser = await chromium.launch();
async function open({ ua, lang = "en", startBlocked = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, ...(ua ? { userAgent: ua } : {}) });
  const page = await ctx.newPage();
  page.errors = [];
  if (startBlocked) await page.addInitScript(() => (window.__startBlocked = true));
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.route("https://www.youtube.com/iframe_api", (r) => r.fulfill({ contentType: "text/javascript", body: stub }));
  await page.goto(`${BASE}/${lang}`);
  const b = (name) => page.getByRole("button", { name, exact: true });
  await b("Just a party").click();
  for (let i = 0; i < 3; i++) await b("Next").click();
  await b("Large 30+ people · shorter, punchier cuts").click().catch(() => {});
  await b("Build set").click();
  await page.waitForSelector(".booth");
  await b("Play").click();
  await b("I agree, start the music").click();
  const live = () => page.evaluate(() => [...document.querySelectorAll("ol.mt-8 > li")].findIndex((l) => l.ariaCurrent === "true"));
  const until = (i, ms = 30000) => page.waitForFunction((i) => document.querySelectorAll("ol.mt-8 > li")[i]?.ariaCurrent === "true", i, { timeout: ms });
  return { ctx, page, b, live, until };
}
const silence = (page, from) =>
  page.evaluate((from) => {
    let worst = 0, start = null;
    for (const s of window.__log.filter((x) => x.t >= from)) {
      const loud = s.v.some((v) => v > 5);
      if (!loud) start ??= s.t; else if (start !== null) { worst = Math.max(worst, s.t - start); start = null; }
    }
    if (start !== null) worst = Math.max(worst, window.__log.at(-1).t - start);
    return Math.round(worst);
  }, from);
const now = (page) => page.evaluate(() => performance.now());

scenarios.playback = async (check) => { // ---------- normal playback ----------
  const { ctx, page, b, live, until } = await open();
  await until(0);
  const t0 = await now(page);
  await until(3, 90000);
  await page.waitForTimeout(1800);
  check("plays song after song by itself", (await live()) === 3);
  const gap = await silence(page, t0 + 100);
  check("no silence between songs", gap < 120, `${gap} ms`);
  const power = await page.evaluate((t0) => {
    const both = window.__log.filter((s) => s.t > t0 && s.v.every((v) => v > 0)).map((s) => Math.hypot(...s.v));
    return { n: both.length, min: Math.min(...both), max: Math.max(...both) };
  }, t0);
  check("crossfade keeps equal power", power.n > 100 && power.min > 90 && power.max < 110, `${power.n} samples, ${power.min.toFixed(0)}-${power.max.toFixed(0)}`);

  await b("Next song").click();
  await until(4, 3000);
  check("skip", true);
  await page.waitForTimeout(1200);
  await b("Previous song").click();
  await until(3, 5000);
  check("back", true);
  await page.waitForTimeout(900);
  await b("Pause").click();
  await page.waitForTimeout(500);
  const p1 = await page.evaluate(() => window.__log.at(-1).v);
  check("pause silences everything", p1.every((v) => v === 0), p1);
  await b("Play").click();
  await page.waitForTimeout(400);
  const p2 = await page.evaluate(() => window.__log.at(-1).v);
  check("resume", Math.max(...p2) === 100, p2);

  await b("Play full song").click();
  const at = await live();
  await page.waitForTimeout(14000); // 70 s of video, longer than any cut
  check("play full song ignores the cut", (await live()) === at);
  await page.evaluate(() => document.querySelectorAll("ol.mt-8 > li button")[24].click());
  await until(24, 5000);
  check("jump to a song in the list", true);
  await page.waitForFunction(() => document.querySelectorAll("ol.mt-8 > li").length === 60, null, { timeout: 5000 });
  const titles = await page.evaluate(() => [...document.querySelectorAll("ol.mt-8 > li .font-semibold")].map((x) => x.textContent + x.nextElementSibling?.textContent));
  check("adds 30 more songs without repeats", new Set(titles).size === titles.length, `${titles.length} songs`);
  for (let i = 0; i < 12; i++) await b("Next song").click(); // someone hammers the button
  await page.waitForTimeout(3000);
  const h = await page.evaluate(() => window.__log.at(-1).v);
  check("survives hammering skip", Math.max(...h) === 100 && h.filter((v) => v > 0).length === 1, h);
  check("no script errors", !page.errors.length, page.errors.join("; "));

  const answers = [false, true];
  page.on("dialog", (d) => (d.type() === "confirm" && !answers.shift() ? d.dismiss() : d.accept()));
  const songs = page.getByRole("link", { name: "Songs", exact: true });
  await songs.click();
  await page.waitForTimeout(500);
  check("leaving mid-set asks first", page.url().endsWith("/en") && Math.max(...(await page.evaluate(() => window.__log.at(-1).v))) > 60);
  await songs.click();
  await page.waitForURL("**/songs");
  await page.waitForTimeout(500);
  check("leaving stops the players", (await page.evaluate(() => window.__decks.length)) === 0);
  await page.goBack();
  await b("Play").click();
  await page.waitForFunction(() => Math.max(0, ...window.__log.at(-1).v) === 100, null, { timeout: 5000 });
  check("coming back and pressing Play works", true);
  await b("Reshuffle").click();
  await page.waitForTimeout(1500);
  check("reshuffle stops the old players", (await page.evaluate(() => window.__decks.length)) === 0);
  await ctx.close();
};

scenarios.broken = async (check) => { // ---------- broken videos ----------
  const { ctx, page, b, live, until } = await open();
  await until(0);
  // break everything except what is loaded right now, then heal after two failures
  await page.evaluate(() => { window.__blockAll = true; });
  await b("Next song").click(); // the preloaded song still works
  await page.waitForTimeout(700);
  await page.evaluate(() => setTimeout(() => (window.__blockAll = false), 250));
  const t0 = await now(page);
  const before = await live();
  await page.waitForFunction((n) => { const l = [...document.querySelectorAll("ol.mt-8 > li")].findIndex((x) => x.ariaCurrent === "true"); return l > n; }, before, { timeout: 40000 });
  await page.waitForTimeout(1800);
  check("skips unavailable videos without a gap", (await silence(page, t0)) < 120, `${await silence(page, t0)} ms, song ${before + 1} -> ${(await live()) + 1}`);
  // next song never loads: keep playing the current one
  await page.evaluate(() => { const o = window.YT.Player.prototype.loadVideoById; window.YT.Player.prototype.loadVideoById = function (a) { window.__hang.add(a.videoId); return o.call(this, a); }; });
  const t1 = await now(page);
  await b("Next song").click();
  await page.waitForTimeout(6000);
  check("keeps the music on while the next song hangs", (await silence(page, t1)) < 200, `${await silence(page, t1)} ms`);
  check("no script errors", !page.errors.length, page.errors.join("; "));
  await ctx.close();
};

scenarios.start = async (check) => { // ---------- the first songs of the set don't load ----------
  const songs = JSON.parse(fs.readFileSync(new URL("../src/data/songs.json", import.meta.url), "utf8"));
  const { ctx, page } = await open({ startBlocked: true });
  const seen = () => page.evaluate(() => ({ id: window.__decks[0]?.id, title: document.querySelector('[data-deck="A"] .display.truncate')?.textContent }));
  const titleOf = (id) => songs.find((s) => s.youtube.includes(id))?.title;
  await page.waitForFunction(() => window.__decks?.[0]?.id);
  const first = (await seen()).id;
  await page.waitForFunction((id) => window.__decks[0].id !== id && document.querySelector('[data-deck="A"] .display.truncate'), first);
  await page.evaluate(() => { window.__blockAll = false; });
  await page.waitForFunction(() => Math.max(...(window.__log.at(-1)?.v ?? [0])) === 100, null, { timeout: 10000 });
  const s = await seen();
  check("starts with the first song that works", s.id !== first);
  check("deck A names the song it really holds", s.title === titleOf(s.id), `${s.title} / ${titleOf(s.id)}`);
  check("no script errors", !page.errors.length, page.errors.join("; "));
  await ctx.close();
  // and while still loading
  const again = await open({ startBlocked: true });
  await again.page.waitForFunction(() => window.__decks?.[0]?.id);
  let wrong = 0, n = 0;
  for (let i = 0; i < 12; i++) {
    const r = await again.page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res({ id: window.__decks[0].id, st: window.__decks[0].st, title: document.querySelector('[data-deck="A"] .display.truncate')?.textContent })))));
    if (r.st === 3) { n++; if (r.title !== titleOf(r.id)) wrong++; }
    await again.page.waitForTimeout(60);
  }
  check("also while it is still loading", n > 3 && wrong <= 1, `${wrong} of ${n} samples wrong`);
  await again.ctx.close();
};

scenarios.wifi = async (check) => { // ---------- bad Wi-Fi ----------
  const { ctx, page, live, until } = await open();
  await until(0);
  await page.waitForTimeout(900); // next song is buffered
  const t0 = await now(page);
  await page.evaluate(() => window.__decks.find((d) => d.st === 1).stall());
  await until(1, 9000);
  check("moves on when the live video stalls", (await silence(page, t0)) < 6500, `${await silence(page, t0)} ms`);
  await page.waitForTimeout(1500);
  await ctx.setOffline(true);
  await page.evaluate(() => { const P = window.YT.Player.prototype; window.__load = P.loadVideoById; P.loadVideoById = function (a) { window.__hang.add(a.videoId); return window.__load.call(this, a); }; window.__decks.forEach((d) => d.stall()); });
  const i = await live();
  await page.waitForTimeout(24000);
  check("a network drop doesn't burn through the queue", (await live()) - i <= 1, `song ${i + 1} -> ${(await live()) + 1}`);
  await page.evaluate(() => { window.YT.Player.prototype.loadVideoById = window.__load; window.__hang.clear(); });
  await ctx.setOffline(false);
  await page.waitForFunction(() => Math.max(...window.__log.at(-1).v) === 100, null, { timeout: 30000 });
  check("music comes back after the network does", true);
  check("no script errors", !page.errors.length, page.errors.join("; "));
  await ctx.close();
};

scenarios.iphone = async (check) => { // ---------- iPhone: one player, second tap ----------
  const { ctx, page, b, until } = await open({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1" });
  await page.waitForFunction(() => window.__decks?.length === 1);
  check("iPhone uses a single player", true);
  await page.waitForTimeout(300);
  await b("Play").click();
  await until(0, 3000);
  await b("Next song").click();
  await until(1, 3000);
  await until(2, 40000);
  check("iPhone moves on by itself", true);
  check("no script errors", !page.errors.length, page.errors.join("; "));
  await ctx.close();
};

// The scenarios don't share anything, so they run side by side.
const only = process.argv.slice(2);
const names = Object.keys(scenarios).filter((n) => !only.length || only.includes(n));
let failures = 0;
await Promise.all(
  names.map(async (name) => {
    const lines = [];
    const check = (what, ok, info = "") => {
      if (!ok) failures++;
      lines.push(`${ok ? "ok  " : "FAIL"} ${what}${info !== "" ? `  (${info})` : ""}`);
    };
    try {
      await scenarios[name](check);
    } catch (e) {
      check(`scenario stopped: ${String(e.message).split("\n")[0]}`, false);
    }
    console.log(`\n${name}\n${lines.join("\n")}`);
  }),
);
await browser.close();
console.log(failures ? `\n${failures} check(s) failed` : `\nall checks passed (${names.length} scenarios)`);
process.exit(failures || !names.length ? 1 : 0);
