#!/usr/bin/env node
// Drives the real UI in Chromium against a simulated YouTube player that runs 5x faster.
// Checks the things a party would notice: silence, two songs at once, getting stuck.
//
// Run: npm run build && npx next start -p 3210 &   then   node tests/engine.mjs [playback|queue|...]
import fs from "node:fs";
import { createRequire } from "node:module";
import { stub } from "./youtube-stub.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:3210";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";

const scenarios = {};
const browser = await chromium.launch();

/** Opens the start page. `party()` then goes all the way to the first song. */
async function open({ ua, path = "/en", startBlocked, needTap, viewport = { width: 1280, height: 860 }, setup } = {}) {
  const ctx = await browser.newContext({ viewport, ...(ua ? { userAgent: ua } : {}) });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.errors = [];
  await page.addInitScript(([a, b]) => Object.assign(window, { __startBlocked: a, __needTap: b }), [startBlocked, needTap]);
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.route("https://www.youtube.com/iframe_api", (r) => r.fulfill({ contentType: "text/javascript", body: stub }));
  if (setup) await setup(page, ctx);
  await page.goto(BASE + path);
  const b = (name) => page.getByRole("button", { name, exact: true });
  const live = () => page.evaluate(() => Number(document.querySelector(".player")?.dataset.index ?? -1));
  const until = (i, ms = 30000) => page.waitForFunction((i) => document.querySelector(".player")?.dataset.index === String(i), i, { timeout: ms });
  const list = () => page.evaluate(() => [...document.querySelectorAll(".upnext li")].map((x) => `${x.querySelector("b").textContent} / ${x.querySelector(".row-text span").lastChild.textContent}`));
  const title = () => page.locator("[data-now]").textContent();
  const loud = () => page.evaluate(() => Math.max(0, ...(window.__log?.at(-1)?.v ?? [])));
  const party = async () => {
    // big parties get the shortest clips, which keeps this quick
    await page.locator(".controls-vibe").click();
    await page.getByRole("radio", { name: "Over 30" }).click();
    await b("Done").click();
    await b("Start the music").click();
    await b("I agree, start").click();
  };
  return { ctx, page, b, live, until, list, title, loud, party };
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
  const { ctx, page, b, live, until, list, loud, party } = await open();
  await party();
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
  check("pause silences everything", (await loud()) === 0);
  await b("Play").click();
  await page.waitForTimeout(400);
  check("resume", (await loud()) === 100);

  await page.getByRole("switch", { name: "Play in full" }).click();
  const at = await live();
  await page.waitForTimeout(14000); // 70 s of video, longer than any cut
  check("play in full ignores the cut", (await live()) === at);
  await page.locator(".upnext .row").nth(24 - at - 1).click();
  await b("Play now").click();
  await until(24, 5000);
  check("jump to a song in the list", true);
  await page.waitForFunction(() => document.querySelectorAll(".upnext li").length === 60 - 25, null, { timeout: 5000 });
  const rest = await list();
  check("adds 30 more songs without repeats", new Set(rest).size === rest.length, `${rest.length} to come`);
  for (let i = 0; i < 12; i++) await b("Next song").click(); // someone hammers the button
  await page.waitForTimeout(3000);
  const h = await page.evaluate(() => window.__log.at(-1).v);
  check("survives hammering skip", Math.max(...h) === 100 && h.filter((v) => v > 0).length === 1, h);
  check("no script errors", !page.errors.length, page.errors.join("; "));
  await ctx.close();
};

scenarios.leaving = async (check) => { // ---------- leaving and coming back ----------
  const { ctx, page, b, until, loud, party } = await open();
  await party();
  await until(0);
  const answers = [false, true];
  page.on("dialog", (d) => (d.type() === "confirm" && !answers.shift() ? d.dismiss() : d.accept()));
  const songs = page.getByRole("link", { name: "Songs", exact: true });
  await songs.click();
  await page.waitForTimeout(500);
  check("leaving mid-set asks first", page.url().endsWith("/en") && (await loud()) > 60);
  await songs.click();
  await page.waitForURL("**/songs");
  await page.waitForTimeout(500);
  check("leaving stops the players", (await page.evaluate(() => window.__decks.length)) === 0);
  await page.goBack();
  await b("Play").click();
  await page.waitForFunction(() => Math.max(0, ...window.__log.at(-1).v) === 100, null, { timeout: 5000 });
  check("coming back and pressing Play works", true);
  await b("Next song").click();
  await page.waitForTimeout(2600);
  await b("More").click();
  await b("End the party").click();
  await page.waitForTimeout(400);
  check("ending the party stops the music", (await loud()) === 0);
  const facts = await page.locator(".sheet .facts").innerText();
  check("and shows what played", /skipped/.test(facts) && (await page.locator(".sheet ol li").count()) >= 2, facts.replace(/\s+/g, " "));
  await b("New set").click();
  await page.waitForSelector(".setup");
  check("a new set goes back to the start", (await page.evaluate(() => window.__decks.length)) === 0);
  check("no script errors", !page.errors.length, page.errors.join("; "));
  await ctx.close();
};

scenarios.queue = async (check) => { // ---------- changing the list while it plays ----------
  const { ctx, page, b, until, list, title, loud, party } = await open();
  await page.route("**/api/video?*", (r) => (r.request().url().includes("AAAAAAAAAAA") ? r.fulfill({ status: 404, json: { error: "not_playable" } }) : r.continue()));
  await party();
  await until(0);
  await page.waitForTimeout(800);
  const status = page.locator(".toast");
  const row = (i) => page.locator(".upnext .row").nth(i);
  const t0 = await now(page);
  let was = await list();

  await row(6).click();
  await b("Play next").click();
  let is = await list();
  check("play next", is[0] === was[6] && is[1] === was[0]);

  was = is;
  await row(1).click();
  await b("Remove").click();
  check("remove", !(await list()).includes(was[1]));
  await b("Undo").click();
  check("undo brings it back to its place", (await list())[1] === was[1]);

  await page.locator(".upnext .handle").nth(2).focus();
  await page.keyboard.press("ArrowUp");
  is = await list();
  check("reorder with the keyboard", is[1] === was[2] && is[2] === was[1]);
  check("the handle keeps the focus", await page.evaluate(() => document.activeElement.className === "handle"));
  was = is;
  const from = await page.locator(".upnext .handle").nth(4).boundingBox();
  const to = await page.locator(".upnext .handle").nth(1).boundingBox();
  await page.mouse.move(from.x + 10, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, to.y + 20, { steps: 8 });
  await page.mouse.up();
  is = await list();
  check("reorder by dragging", is[1] === was[4] && is[2] === was[1], is.slice(0, 3).join(", "));

  // guests ask for songs
  await b("Add a song").click();
  await page.keyboard.type("abba danc");
  await b("Play Dancing Queen next").click();
  check("search and add", (await list())[0].startsWith("Dancing Queen") && /Dancing Queen/.test(await status.textContent()));
  await page.keyboard.press("/");
  await page.keyboard.type("https://youtu.be/AAAAAAAAAAA");
  await page.getByText("This video can't be played here").waitFor();
  check("a link that can't be played says so", true);
  await b("Close").click();
  await b("Next song").click();
  await page.waitForFunction(() => document.querySelector("[data-now]").textContent === "Dancing Queen", null, { timeout: 5000 });
  check("the wish plays next", true);
  await page.waitForTimeout(900);

  // the slider
  const slider = page.getByRole("slider");
  const box = await slider.boundingBox();
  const max = Number(await slider.getAttribute("aria-valuemax"));
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
  await page.waitForTimeout(500);
  const pos = Number(await slider.getAttribute("aria-valuenow"));
  check("seek with the slider", Math.abs(pos - max * 0.9) < 12, `${pos} of ${max}`);
  check("seeking past the cut plays on to the end", (await title()) === "Dancing Queen" && (await page.getByRole("switch", { name: "Play in full" }).getAttribute("aria-checked")) === "true");

  // cuts
  await row(0).click();
  const times = () => page.locator(".sheet .stepper output").allTextContents();
  const [in1, out1] = await times();
  await b("Start 5 seconds later").click();
  await b("End 10 seconds later").click();
  const [in2, out2] = await times();
  check("adjust a clip", in1 !== in2 && out1 !== out2, `${in1}-${out1} -> ${in2}-${out2}`);
  await page.keyboard.press("Escape");

  // a new vibe keeps the current song and the wishes
  await b("Add a song").click();
  await page.keyboard.type("nena");
  await b("Play 99 Luftballons next").click();
  await b("Change the vibe").click();
  await page.getByRole("radio", { name: "English", exact: true }).click();
  await b("Wind-down").click();
  const before = await title();
  await b("From the next song on").click();
  await page.waitForFunction(() => /changes with the next song/.test(document.querySelector(".toast")?.textContent), null, { timeout: 5000 });
  is = await list();
  check("a new vibe keeps the current song and wishes", (await title()) === before && is[0].startsWith("99 Luftballons"));
  const library = JSON.parse(fs.readFileSync(new URL("../src/data/songs.json", import.meta.url), "utf8"));
  const langs = is.slice(1).map((x) => library.find((s) => x === `${s.title} / ${s.artist}`)?.lang);
  check("and changes everything after them", langs.length === 30 && langs.every((l) => l === "en"), `${langs.length} songs`);

  // keyboard shortcuts
  await page.locator("h1").click();
  await page.keyboard.press("k");
  await page.waitForTimeout(300);
  check("K pauses", (await loud()) === 0);
  await page.keyboard.press("k");
  await page.waitForTimeout(300);
  const gap = await silence(page, t0);
  check("the music never stopped on its own", gap < 800, `longest silence ${gap} ms, the pause`);
  await page.keyboard.press("s");
  await page.waitForFunction(() => document.querySelector("[data-now]").textContent === "99 Luftballons", null, { timeout: 5000 });
  check("S skips", true);
  check("no script errors", !page.errors.length, page.errors.join("; "));
  await ctx.close();
};

scenarios.learning = async (check) => { // ---------- it notices what gets skipped ----------
  const { ctx, page, b, until, list, party } = await open();
  await party();
  await until(0);
  const seen = {};
  const library = JSON.parse(fs.readFileSync(new URL("../src/data/songs.json", import.meta.url), "utf8"));
  const genre = (title) => library.find((s) => s.title === title)?.genre;
  let twice = null;
  for (let i = 0; i < 25 && !twice; i++) {
    const g = genre(await page.locator("[data-now]").textContent());
    seen[g] = (seen[g] ?? 0) + 1;
    if (seen[g] === 2) twice = g;
    const before = await page.locator(".player").getAttribute("data-index");
    await b("Next song").click();
    if (!twice) await page.waitForFunction((n) => document.querySelector(".player").dataset.index !== n, before);
    if (!twice) await page.waitForTimeout(700);
  }
  await page.waitForFunction(() => /Got it: less/.test(document.querySelector(".toast")?.textContent), null, { timeout: 5000 });
  const left = (await list()).filter((x) => genre(x.split(" / ")[0]) === twice).length;
  check("two quick skips mean less of that music", left <= 2, `${left} ${twice} songs of ${(await list()).length} left`);

  // saved sets
  await b("More").click();
  await page.locator(".sheet input").fill("Test party");
  await b("Save").click();
  await page.getByText("Saved on this device.").waitFor();
  const songs = await list();
  page.on("dialog", (d) => d.accept());
  await page.reload();
  await b("My sets").click();
  await b("Play Test party").click();
  await page.waitForFunction(() => document.querySelector(".player")?.dataset.index === "0");
  check("a saved set plays after a reload", (await list()).join().includes(songs.slice(0, 5).join()));
  await b("More").click();
  await b("My sets").click();
  await b("Delete Test party").click();
  await b("Undo").click();
  check("deleting a saved set can be undone", (await b("Play Test party").count()) === 1);
  check("no script errors", !page.errors.length, page.errors.join("; "));
  await ctx.close();
};

scenarios.setup = async (check) => { // ---------- the start screen ----------
  const { ctx, page, b } = await open();
  let asked = null;
  await page.route("**/api/set", async (r) => {
    asked = r.request().postDataJSON().answers;
    await r.continue();
  });
  const wallpaper = () => page.evaluate(() => document.querySelector(".wallpaper stop").getAttribute("stop-color"));
  const day = await wallpaper();
  await b("Wedding").click();
  await b("Dinner").click();
  check("each occasion has its own colours", (await wallpaper()) !== day);
  // drag the glass over the languages
  const tabs = await page.locator(".controls-lang").boundingBox();
  await page.mouse.move(tabs.x + tabs.width / 2, tabs.y + 30);
  await page.mouse.down();
  await page.mouse.move(tabs.x + tabs.width * 0.8, tabs.y + 30, { steps: 6 });
  const held = await page.locator(".tabs-pill").getAttribute("data-held");
  await page.mouse.move(tabs.x + tabs.width * 0.15, tabs.y + 30, { steps: 6 });
  await page.mouse.up();
  check("drag the language", held === "true" && (await page.getByRole("radio", { name: "German", exact: true }).getAttribute("aria-checked")) === "true");
  await page.getByRole("radio", { name: "English", exact: true }).click();
  check("tap the language after a drag", (await page.getByRole("radio", { name: "English", exact: true }).getAttribute("aria-checked")) === "true");
  // the button gives way under the finger
  const start = await b("Start the music").boundingBox();
  await page.mouse.move(start.x + 40, start.y + 20);
  await page.mouse.down();
  const bent = await page.waitForFunction(() => document.querySelector(".controls-start").style.transform.match(/scale\(1\.0[1-9].*/)?.[0], null, { timeout: 3000 }).then((x) => x.jsonValue(), () => "");
  await page.mouse.up();
  check("the button swells when pressed", bent !== "", bent);
  await page.waitForSelector(".player");
  check("asks for the right music", asked.occasion === "hochzeit" && asked.kind === "dinner" && asked.moment === "background" && asked.langs.join() === "en", JSON.stringify(asked));
  await b("Cancel").click();
  check("without consent nothing loads from YouTube", (await page.evaluate(() => typeof window.YT)) === "undefined");

  // Playwright's own scripts count as a tap, so say that there was none
  const untouched = (page) => page.addInitScript(() => Object.defineProperty(navigator, "userActivation", { value: { hasBeenActive: false } }));
  const link = await open({ path: "/en?g=ndw&play=1", setup: untouched });
  await link.page.waitForSelector(".player");
  await link.page.waitForTimeout(500);
  check("a link to a kind of music opens a set, ready to play", (await link.list()).length === 29 && (await link.live()) === -1 && (await link.page.locator("dialog[open]").count()) === 0);
  await link.b("Play").click();
  await link.b("I agree, start").click();
  await link.until(0);
  check("one tap starts it", true);

  const insta = await open({ ua: `${IPHONE} Instagram 300.0` });
  await insta.b("Start the music").click();
  check("inside Instagram it says to open the browser", await insta.page.getByText("Instagram stops the music").isVisible());
  for (const p of [page, link.page, insta.page]) check("no script errors", !p.errors.length, p.errors.join("; "));
  await Promise.all([ctx, link.ctx, insta.ctx].map((c) => c.close()));
};

scenarios.refill = async (check) => { // ---------- the server is away when the list runs short ----------
  const { ctx, page, b, until, party } = await open();
  await party();
  await until(0);
  let failed = 0;
  await page.route("**/api/set", (r) => (failed++ ? r.continue() : r.fulfill({ status: 500, body: "" })));
  await page.locator(".upnext .row").nth(23).click();
  await b("Play now").click();
  await until(24, 5000);
  await page.waitForFunction(() => document.querySelectorAll(".upnext li").length > 30, null, { timeout: 15000 });
  check("asks again when loading more songs failed", failed === 2, `${failed} requests`);
  await ctx.close();
};

scenarios.christmas = async (check) => { // ---------- what ends up in a set ----------
  const ask = async (answers, exclude = []) => {
    const r = await fetch(`${BASE}/api/set`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ answers, exclude }) });
    return (await r.json()).cues;
  };
  const base = { occasion: "party", langs: ["de", "en"], genres: [], moment: "peak", crowd: "medium" };
  const share = (cues) => cues.filter((c) => c.genre === "christmas").length / cues.length;
  const plain = await Promise.all(Array.from({ length: 6 }, () => ask(base)));
  check("no Christmas songs at a normal party", plain.every((c) => share(c) === 0));
  const xmas = { ...base, occasion: "weihnachtsfeier" };
  const party = share(await ask({ ...xmas, kind: "xmas-party", genres: ["christmas", "deutschpop", "pop", "throwback"] }));
  check("a Christmas party mixes them in", party > 0.25 && party < 0.55, `${Math.round(party * 100)} %`);
  const all = await ask({ ...xmas, kind: "xmas-all", genres: ["christmas"] });
  check("Christmas songs only means only those", share(all) === 1, `${all.length} songs`);
  const played = all.map((c) => c.id);
  const further = [];
  for (let i = 0; i < 5; i++) {
    const next = await ask({ ...xmas, kind: "xmas-all", genres: ["christmas"] }, played);
    further.push(next);
    played.push(...next.map((c) => c.id));
  }
  check("and it goes on when all of them were played", further.every((c) => c.length > 10 && share(c) === 1) && new Set(played).size < played.length, `${further.map((c) => c.length).join(", ")} songs`);
  for (const lang of ["de", "en"]) {
    const own = await ask({ ...xmas, kind: "xmas-all", langs: [lang], genres: ["christmas"] });
    const n = own.filter((c) => c.lang === lang).length;
    check(`mostly the chosen language at Christmas (${lang})`, n > own.length / 2, `${n} of ${own.length}`);
  }
  const abba = await Promise.all(Array.from({ length: 6 }, () => ask({ ...base, langs: ["en"], artists: ["ABBA"] })));
  check("favourite artists come up", abba.every((c) => c.some((x) => x.artist === "ABBA")));
  const calm = await ask({ ...base, moment: "background" });
  check("background music is calm", calm.reduce((n, c) => n + c.energy, 0) / calm.length < 6, `${(calm.reduce((n, c) => n + c.energy, 0) / calm.length).toFixed(1)} of 10`);
  const find = async (q) => (await (await fetch(`${BASE}/api/search?q=${encodeURIComponent(q)}`)).json()).songs.map((s) => s.title);
  check("search ignores accents and case", (await find("CORDULA grun")).join() === "Cordula Grün");
  const bad = await fetch(`${BASE}/api/video?id=../../etc`);
  check("the video lookup only takes video IDs", bad.status === 400);
};

scenarios.layout = async (check) => { // ---------- nothing may cover the YouTube players ----------
  await Promise.all(
    [["desktop", 1280, 800], ["small laptop", 1024, 640], ["tablet", 820, 1180], ["phone", 390, 844], ["small phone", 360, 640], ["phone on its side", 844, 390]].map(async ([name, width, height]) => {
      const { ctx, page, b, until, party } = await open({ viewport: { width, height } });
      await party();
      await until(0);
      const clear = () =>
        page.evaluate(() => {
          const box = (e) => e.getBoundingClientRect();
          const live = box(document.querySelector('.tile[data-live="true"]'));
          const over = [...document.querySelectorAll("dialog[open], .dock-buttons, .toast")].filter((e) => {
            const r = box(e);
            return r.left < live.right && r.right > live.left && r.top < live.bottom && r.bottom > live.top;
          });
          return { size: [live.width, live.height].join("x"), over: over.map((e) => e.className), wide: document.documentElement.scrollWidth > innerWidth };
        });
      const states = [await clear()];
      for (const button of ["Change the vibe", "Add a song", "More"]) {
        await b(button).click();
        await page.evaluate(() => { scrollTo(0, 0); return Promise.all(document.querySelector("dialog[open]").getAnimations().map((a) => a.finished)).then(() => {}); });
        states.push(await clear());
        const inside = await page.evaluate(() => { const r = document.querySelector("dialog[open]").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.height > 150; });
        if (!inside) states.push({ size: "", over: [`${button} doesn't fit`] });
        await page.keyboard.press("Escape");
      }
      const bad = states.filter((s) => s.over.length || s.wide || (s.size && s.size !== "200x200"));
      check(name, !bad.length, bad.length ? JSON.stringify(bad) : "");
      await ctx.close();
    }),
  );
};

scenarios.broken = async (check) => { // ---------- broken videos ----------
  const { ctx, page, b, live, until, party } = await open();
  await party();
  await until(0);
  // break everything except what is loaded right now, then heal after two failures
  await page.evaluate(() => { window.__blockAll = true; });
  await b("Next song").click(); // the preloaded song still works
  await page.waitForTimeout(700);
  await page.evaluate(() => setTimeout(() => (window.__blockAll = false), 250));
  const t0 = await now(page);
  const before = await live();
  await page.waitForFunction((n) => Number(document.querySelector(".player").dataset.index) > n, before, { timeout: 40000 });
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
  const { ctx, page, party } = await open({ startBlocked: true });
  await party();
  const seen = () => page.evaluate(() => ({ id: window.__decks[0]?.id, title: document.querySelector('[data-now]')?.textContent }));
  const titleOf = (id) => songs.find((s) => s.youtube.includes(id))?.title;
  await page.waitForFunction(() => window.__decks?.[0]?.id);
  const first = (await seen()).id;
  await page.waitForFunction((id) => window.__decks[0].id !== id && document.querySelector('[data-now]'), first);
  await page.evaluate(() => { window.__blockAll = false; });
  await page.waitForFunction(() => Math.max(...(window.__log.at(-1)?.v ?? [0])) === 100, null, { timeout: 10000 });
  const s = await seen();
  check("starts with the first song that works", s.id !== first);
  check("the big title names the song that is really loaded", s.title === titleOf(s.id), `${s.title} / ${titleOf(s.id)}`);
  check("no script errors", !page.errors.length, page.errors.join("; "));
  await ctx.close();
  // and while still loading
  const again = await open({ startBlocked: true });
  await again.party();
  await again.page.waitForFunction(() => window.__decks?.[0]?.id);
  let wrong = 0, n = 0;
  for (let i = 0; i < 12; i++) {
    const r = await again.page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res({ id: window.__decks[0].id, st: window.__decks[0].st, title: document.querySelector('[data-now]')?.textContent })))));
    if (r.st === 3) { n++; if (r.title !== titleOf(r.id)) wrong++; }
    await again.page.waitForTimeout(60);
  }
  check("also while it is still loading", n > 3 && wrong <= 1, `${wrong} of ${n} samples wrong`);
  await again.ctx.close();
  // the browser wants another tap before it plays sound
  const tap = await open({ needTap: true });
  await tap.party();
  await tap.page.getByText("waiting for a tap").waitFor();
  const id = await tap.page.evaluate(() => window.__decks[0].id);
  await tap.page.waitForTimeout(6000);
  check("waits when the browser wants a tap", id === (await tap.page.evaluate(() => window.__decks[0].id)));
  await tap.b("Play").click();
  await tap.until(0, 3000);
  check("and starts with it", true);
  await tap.ctx.close();
};

scenarios.wifi = async (check) => { // ---------- bad Wi-Fi ----------
  const { ctx, page, live, until, party } = await open();
  await party();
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
  const { ctx, page, b, until, party } = await open({ ua: IPHONE, viewport: { width: 390, height: 844 } });
  await party();
  await page.getByText("Turn off silent mode").waitFor();
  check("iPhone uses a single player", (await page.evaluate(() => window.__decks.length)) === 1);
  await page.locator(".sheet").getByRole("button", { name: "Start the music" }).click();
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
