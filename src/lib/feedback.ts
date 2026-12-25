// What this device has learned about songs, plus event reporting.
//
// Everything here lives in localStorage. Skips and cut corrections change future sets
// on this device; sharing them between users needs a database (see api/events).

import type { Cue } from "./set-builder";

type SongFeedback = { quickSkips?: number; entryAdj?: number; endAdj?: number };
type Store = Record<string, SongFeedback>;

const KEY = "pawrty.feedback";
const CONSENT_KEY = "pawrty.youtube-consent";
const ENTRY_STEP = 5;
const END_STEP = 10;
const QUICK_SKIP_SEC = 20;
const SKIPS_TO_DROP = 2;

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "") as T;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private mode or storage full: feedback just isn't remembered
  }
}
function update(id: string, fn: (f: SongFeedback) => SongFeedback) {
  const s = read<Store>(KEY, {});
  s[id] = fn(s[id] ?? {});
  write(KEY, s);
}

export const hasConsent = () => read<boolean>(CONSENT_KEY, false) === true;
export const giveConsent = () => write(CONSENT_KEY, true);
export function withdrawConsent() {
  try {
    localStorage.removeItem(CONSENT_KEY);
  } catch {}
}

/** Songs skipped right away more than once are left out of future sets. */
export function droppedSongs() {
  return Object.entries(read<Store>(KEY, {}))
    .filter(([, f]) => (f.quickSkips ?? 0) >= SKIPS_TO_DROP)
    .map(([id]) => id);
}

export function noteSkip(cue: Cue, at: number) {
  if (at - cue.entry <= QUICK_SKIP_SEC) update(cue.id, (f) => ({ ...f, quickSkips: (f.quickSkips ?? 0) + 1 }));
}
export function noteCutEarly(cue: Cue) {
  update(cue.id, (f) => ({ ...f, endAdj: Math.min(60, (f.endAdj ?? 0) + END_STEP) }));
}
export function noteCameInLate(cue: Cue) {
  update(cue.id, (f) => ({ ...f, entryAdj: Math.max(-30, (f.entryAdj ?? 0) - ENTRY_STEP) }));
}

/** Applies this device's corrections to a fresh set. */
export function applyFeedback(cues: Cue[]): Cue[] {
  const s = read<Store>(KEY, {});
  return cues.map((c) => {
    const f = s[c.id];
    if (!f) return c;
    const adjust = <T extends { entry: number; end: number | null }>(w: T): T => ({
      ...w,
      entry: Math.max(0, w.entry + (f.entryAdj ?? 0)),
      end: w.end === null ? null : w.end + (f.endAdj ?? 0),
    });
    return { ...adjust(c), cuts: c.cuts.map(adjust) };
  });
}

// ---------- event reporting ----------

type ClientEvent = { type: string; songId?: string; at?: number; value?: string | number };
let queue: (ClientEvent & { t: number })[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

function flush() {
  clearTimeout(timer);
  timer = undefined;
  if (!queue.length) return;
  const events = queue;
  queue = [];
  fetch("/api/events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ events }),
    keepalive: true,
  }).catch(() => {});
}
export function track(e: ClientEvent) {
  queue.push({ ...e, t: Date.now() });
  timer ??= setTimeout(flush, 5000);
}
