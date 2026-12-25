// Two-deck YouTube player with chorus-to-chorus crossfades.
//
// Deck A and deck B are two YouTube IFrame players. While one plays ("live"), the
// other loads the next song muted at its entry point, waits until YouTube reports
// PLAYING (so the video is really buffered), pauses and seeks back ("ready").
// Shortly before the live song reaches its cut point both decks crossfade over
// 1.5 s with an equal-power curve (sin/cos), and the old deck preloads the song
// after that.
//
// On iPhone/iPad web pages can't set the volume, so a single player is used and
// songs switch with a short gap instead of a fade.

import { fitToVideo } from "./fit";
import type { Cue } from "./set-builder";

type YTPlayer = {
  loadVideoById(o: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  setVolume(v: number): void;
  getVolume(): number;
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
};
type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      width: number | string;
      height: number | string;
      host?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (e: { data: number }) => void;
        onError?: (e: { data: number }) => void;
      };
    },
  ) => YTPlayer;
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;

/** Loads the YouTube IFrame API once. Call only after the user agreed to load YouTube. */
export function loadYouTubeApi(): Promise<YTNamespace> {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT!);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => {
      apiPromise = null;
      reject(new Error("youtube_api_failed"));
    };
    document.head.appendChild(s);
  });
  return apiPromise;
}

export function isIOS() {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

const PLAYING = 1;
const ENDED = 0;
const FADE_MS = 1500;
const QUICK_FADE_MS = 500;
const FADE_STEP_MS = 40;
const TICK_MS = 200;
const LOAD_TIMEOUT_MS = 20000; // in the background, while another song plays
const SILENT_TIMEOUT_MS = 8000; // nothing is playing: give up on a video sooner
const STALL_MS = 5000; // live video stuck buffering for this long: move on
const END_FADE_MS = 3000;
const ASK_FOR_MORE_AT = 8; // songs left in the queue

export type DeckId = "A" | "B";
type DeckState = "empty" | "loading" | "ready" | "live";
type Deck = {
  id: DeckId;
  player: YTPlayer;
  state: DeckState;
  cueIndex: number;
  src: number; // which of the cue's youtube ids is loaded
  retried: boolean;
  goLive: boolean; // start audibly as soon as it plays (hard cut / first song)
  loadTimer?: ReturnType<typeof setTimeout>;
};

export type EngineStatus = "idle" | "loading" | "playing" | "paused" | "ended";
export type EngineSnapshot = {
  status: EngineStatus;
  index: number;
  liveDeck: DeckId | null;
  position: number;
  windowStart: number;
  windowEnd: number;
  duration: number;
  full: boolean;
  fading: boolean;
  /** which cue each deck currently holds (-1 = none) */
  deckCue: Record<DeckId, number>;
};

export type EngineEvent =
  | { type: "play"; index: number; cue: Cue }
  | { type: "skip"; index: number; cue: Cue; at: number }
  /** the real video length is known and the window was adjusted to it */
  | { type: "fitted"; index: number; cue: Cue }
  | { type: "unavailable"; index: number; cue: Cue }
  | { type: "error"; index: number; cue: Cue; code: number | string }
  | { type: "set_end" };

type Options = {
  single: boolean;
  onEvent: (e: EngineEvent) => void;
  onNeedMore: () => void;
};

const PLAYER_VARS = {
  controls: 0,
  disablekb: 1,
  fs: 0,
  iv_load_policy: 3,
  playsinline: 1,
  rel: 0,
  autoplay: 0,
};

export class PlayerEngine {
  private decks: Partial<Record<DeckId, Deck>> = {};
  private cues: Cue[] = [];
  private failed = new Set<number>();
  private full = new Set<number>();
  private index = -1;
  private live: DeckId | null = null;
  private pending: { index: number; fadeMs: number } | null = null;
  private fadeTimer?: ReturnType<typeof setInterval>;
  private fadeDone?: () => void;
  private tickTimer?: ReturnType<typeof setInterval>;
  private status: EngineStatus = "idle";
  private askedMoreAt = -1;
  private lastPos = -1;
  private lastMoved = 0;
  private listeners = new Set<(s: EngineSnapshot) => void>();
  private snap: EngineSnapshot = {
    status: "idle", index: -1, liveDeck: null, position: 0, windowStart: 0, windowEnd: 0, duration: 0, full: false, fading: false, deckCue: { A: -1, B: -1 },
  };
  private wakeLock: { release(): Promise<void> } | null = null;
  private destroyed = false;

  private constructor(private opts: Options) {}

  static async create(elA: HTMLElement, elB: HTMLElement | null, opts: Options) {
    const YT = await loadYouTubeApi();
    const engine = new PlayerEngine(opts);
    const make = (id: DeckId, el: HTMLElement) =>
      new Promise<void>((resolve) => {
        const deck: Deck = { id, player: null as unknown as YTPlayer, state: "empty", cueIndex: -1, src: 0, retried: false, goLive: false };
        deck.player = new YT.Player(el, {
          width: "100%",
          height: "100%",
          host: "https://www.youtube-nocookie.com",
          playerVars: { ...PLAYER_VARS, origin: window.location.origin },
          events: {
            onReady: () => resolve(),
            onStateChange: (e) => engine.onState(deck, e.data),
            onError: (e) => engine.onError(deck, e.data),
          },
        });
        engine.decks[id] = deck;
      });
    await Promise.all([make("A", elA), ...(!opts.single && elB ? [make("B", elB)] : [])]);
    document.addEventListener("visibilitychange", engine.onVisibility);
    return engine;
  }

  // ---------- public API ----------

  subscribe(fn: (s: EngineSnapshot) => void) {
    this.listeners.add(fn);
    fn(this.snap);
    return () => this.listeners.delete(fn);
  }

  get snapshot() {
    return this.snap;
  }

  /** Replaces the queue and starts playing at `index`. Must be called from a click. */
  start(cues: Cue[], index = 0) {
    this.cues = cues.slice();
    this.failed.clear();
    this.full.clear();
    this.askedMoreAt = -1;
    this.stopFade();
    for (const d of Object.values(this.decks)) {
      if (!d) continue;
      clearTimeout(d.loadTimer);
      d.player.pauseVideo();
      d.state = "empty";
    }
    this.live = null;
    this.index = -1;
    this.setStatus("loading");
    this.requestWakeLock();
    this.startTick();
    const deck = this.decks.A!;
    this.load(deck, index, true);
  }

  append(cues: Cue[]) {
    this.cues.push(...cues);
    if (this.status === "ended") return;
    this.preloadNext();
  }

  get queue() {
    return this.cues;
  }

  togglePause() {
    const live = this.liveDeck();
    if (!live) return;
    if (this.status === "paused") {
      live.player.playVideo();
      this.setStatus("playing");
      this.requestWakeLock();
    } else if (this.status === "playing") {
      this.finishFadeNow();
      this.liveDeck()?.player.pauseVideo();
      this.setStatus("paused");
    }
  }

  skip() {
    const cue = this.cues[this.index];
    if (cue) this.opts.onEvent({ type: "skip", index: this.index, cue, at: Math.round(this.liveDeck()?.player.getCurrentTime() ?? 0) });
    this.next(QUICK_FADE_MS);
  }

  back() {
    let i = this.index - 1;
    while (i >= 0 && this.failed.has(i)) i--;
    if (i < 0) {
      const live = this.liveDeck();
      if (live) live.player.seekTo(this.cues[this.index].entry, true);
      return;
    }
    this.jumpTo(i, QUICK_FADE_MS);
  }

  jumpTo(index: number, fadeMs = QUICK_FADE_MS) {
    if (index < 0 || index >= this.cues.length) return;
    if (this.status === "paused") {
      this.liveDeck()?.player.playVideo();
      this.status = "playing";
    }
    this.finishFadeNow();
    if (this.opts.single || !this.live) {
      this.load(this.decks.A!, index, true);
      return;
    }
    const idle = this.idleDeck()!;
    if (idle.state === "ready" && idle.cueIndex === index) {
      this.crossfade(this.liveDeck()!, idle, fadeMs);
    } else {
      this.pending = { index, fadeMs };
      this.load(idle, index, false);
    }
  }

  setFull(on: boolean) {
    if (this.index < 0) return;
    if (on) this.full.add(this.index);
    else this.full.delete(this.index);
    this.emit();
  }

  destroy() {
    this.destroyed = true;
    clearInterval(this.tickTimer);
    this.stopFade();
    document.removeEventListener("visibilitychange", this.onVisibility);
    for (const d of Object.values(this.decks)) {
      if (!d) continue;
      clearTimeout(d.loadTimer);
      try {
        d.player.destroy();
      } catch {}
    }
    this.releaseWakeLock();
    this.listeners.clear();
  }

  // ---------- loading ----------

  private load(deck: Deck, index: number, goLive: boolean) {
    clearTimeout(deck.loadTimer);
    deck.cueIndex = index;
    deck.src = 0;
    deck.retried = false;
    deck.goLive = goLive;
    deck.state = "loading";
    if (goLive) this.setStatus("loading");
    this.loadSource(deck);
  }

  private loadSource(deck: Deck) {
    const cue = this.cues[deck.cueIndex];
    const videoId = cue?.youtube[deck.src];
    if (!cue || !videoId) return this.unavailable(deck);
    if (deck.goLive) {
      // silent until the right entry point is known, see goLive()
      deck.player.unMute();
      deck.player.setVolume(0);
    } else {
      deck.player.mute();
    }
    deck.player.loadVideoById({ videoId, startSeconds: cue.entry });
    deck.loadTimer = setTimeout(() => this.onLoadTimeout(deck), deck.goLive ? SILENT_TIMEOUT_MS : LOAD_TIMEOUT_MS);
  }

  private onLoadTimeout(deck: Deck) {
    if (deck.state !== "loading") return;
    if (!navigator.onLine) return this.loadSource(deck); // no network: wait, don't burn through the queue
    const cue = this.cues[deck.cueIndex];
    if (cue) this.opts.onEvent({ type: "error", index: deck.cueIndex, cue, code: "timeout" });
    if (!deck.retried && !deck.goLive) {
      deck.retried = true;
      this.loadSource(deck);
    } else {
      deck.src++;
      deck.retried = false;
      this.loadSource(deck);
    }
  }

  private onError(deck: Deck, code: number) {
    if (this.destroyed) return;
    const cue = this.cues[deck.cueIndex];
    if (cue) this.opts.onEvent({ type: "error", index: deck.cueIndex, cue, code });
    if (deck.state === "live") {
      // a live video broke mid-song: move on
      this.next(0);
      return;
    }
    clearTimeout(deck.loadTimer);
    deck.src++; // 2, 5, 100, 101, 150: this video won't play here; try the next source
    deck.retried = false;
    this.loadSource(deck);
  }

  private unavailable(deck: Deck) {
    clearTimeout(deck.loadTimer);
    const cue = this.cues[deck.cueIndex];
    if (cue) this.opts.onEvent({ type: "unavailable", index: deck.cueIndex, cue });
    this.failed.add(deck.cueIndex);
    const nextIndex = this.nextPlayable(deck.cueIndex);
    deck.state = "empty";
    if (nextIndex === null) {
      if (!this.liveDeck()) this.endSet();
      return;
    }
    if (this.pending && this.pending.index === deck.cueIndex) this.pending.index = nextIndex;
    this.load(deck, nextIndex, deck.goLive);
  }

  private onState(deck: Deck, state: number) {
    if (this.destroyed) return;
    if (state === PLAYING && deck.state === "loading") {
      clearTimeout(deck.loadTimer);
      const planned = this.cues[deck.cueIndex].entry;
      this.fit(deck);
      if (deck.goLive) {
        const entry = this.cues[deck.cueIndex].entry;
        if (Math.abs(entry - planned) > 1) deck.player.seekTo(entry, true);
        this.goLive(deck);
      } else {
        // preloaded: hold it at the entry point
        deck.player.pauseVideo();
        deck.player.seekTo(this.cues[deck.cueIndex].entry, true);
        deck.state = "ready";
        if (this.pending && this.pending.index === deck.cueIndex && this.liveDeck()) {
          const { fadeMs } = this.pending;
          this.pending = null;
          this.crossfade(this.liveDeck()!, deck, fadeMs);
        }
      }
    } else if (state === ENDED && deck.state === "live" && !this.fadeTimer) {
      this.next(0);
    }
  }

  private fit(deck: Deck) {
    const cue = this.cues[deck.cueIndex];
    const fitted = fitToVideo(cue, Math.round(deck.player.getDuration() || 0));
    if (fitted === cue) return;
    this.cues[deck.cueIndex] = fitted;
    this.opts.onEvent({ type: "fitted", index: deck.cueIndex, cue: fitted });
  }

  private goLive(deck: Deck) {
    const prev = this.liveDeck();
    if (prev && prev !== deck) {
      prev.player.pauseVideo();
      prev.state = "empty";
    }
    deck.goLive = false;
    deck.state = "live";
    deck.player.unMute();
    deck.player.setVolume(100);
    this.live = deck.id;
    this.index = deck.cueIndex;
    this.setStatus("playing");
    this.opts.onEvent({ type: "play", index: this.index, cue: this.cues[this.index] });
    this.preloadNext();
  }

  private preloadNext() {
    if (this.opts.single || !this.live) return;
    const idle = this.idleDeck();
    if (!idle || idle.state === "loading" || this.fadeTimer) return;
    const n = this.nextPlayable(this.index);
    if (n === null) return;
    if (idle.state === "ready" && idle.cueIndex === n) return;
    this.load(idle, n, false);
  }

  // ---------- transitions ----------

  private next(fadeMs: number) {
    this.finishFadeNow();
    const n = this.nextPlayable(this.index);
    if (n === null) return this.endSet();
    if (this.opts.single) {
      this.load(this.decks.A!, n, true);
      return;
    }
    const idle = this.idleDeck()!;
    if (idle.state === "ready" && idle.cueIndex === n) {
      this.crossfade(this.liveDeck()!, idle, fadeMs || 1);
    } else {
      // next song isn't buffered yet: keep the current one going until it is
      this.pending = { index: n, fadeMs: fadeMs || FADE_MS };
      if (!(idle.state === "loading" && idle.cueIndex === n)) this.load(idle, n, false);
      if (fadeMs === 0) {
        // the live video ended or broke: hand over without waiting for a fade
        this.pending = null;
        if (idle.state === "loading" && idle.cueIndex === n) {
          idle.goLive = true; // already on its way, start audibly as soon as it plays
          clearTimeout(idle.loadTimer);
          idle.loadTimer = setTimeout(() => this.onLoadTimeout(idle), SILENT_TIMEOUT_MS);
          this.setStatus("loading");
        } else this.load(idle, n, true);
      }
    }
  }

  private crossfade(from: Deck, to: Deck, fadeMs: number) {
    this.stopFade();
    to.player.setVolume(0);
    to.player.unMute();
    to.player.playVideo();
    to.state = "live";
    from.state = "live";
    this.live = to.id;
    this.index = to.cueIndex;
    this.setStatus("playing");
    this.opts.onEvent({ type: "play", index: this.index, cue: this.cues[this.index] });

    const steps = Math.max(1, Math.round(fadeMs / FADE_STEP_MS));
    let k = 0;
    const done = () => {
      clearInterval(this.fadeTimer);
      this.fadeTimer = undefined;
      this.fadeDone = undefined;
      to.player.setVolume(100);
      from.player.pauseVideo();
      from.player.mute();
      from.player.setVolume(100);
      from.state = "empty";
      this.emit();
      this.preloadNext();
    };
    this.fadeDone = done;
    this.fadeTimer = setInterval(() => {
      k++;
      const p = Math.min(1, k / steps);
      to.player.setVolume(Math.round(100 * Math.sin((p * Math.PI) / 2)));
      from.player.setVolume(Math.round(100 * Math.cos((p * Math.PI) / 2)));
      if (p >= 1) done();
    }, FADE_STEP_MS);
    this.emit();
  }

  private finishFadeNow() {
    this.fadeDone?.();
  }

  private stopFade() {
    clearInterval(this.fadeTimer);
    this.fadeTimer = undefined;
    this.fadeDone = undefined;
  }

  private endSet() {
    const live = this.liveDeck();
    this.opts.onEvent({ type: "set_end" });
    if (!live) return this.setStatus("ended");
    const steps = END_FADE_MS / FADE_STEP_MS;
    let k = 0;
    this.stopFade();
    this.fadeTimer = setInterval(() => {
      k++;
      live.player.setVolume(Math.round(100 * (1 - k / steps)));
      if (k >= steps) {
        this.stopFade();
        live.player.pauseVideo();
        live.player.setVolume(100);
        this.setStatus("ended");
        this.releaseWakeLock();
      }
    }, FADE_STEP_MS);
  }

  // ---------- clock ----------

  private startTick() {
    clearInterval(this.tickTimer);
    this.tickTimer = setInterval(() => this.tick(), TICK_MS);
  }

  private tick() {
    const live = this.liveDeck();
    if (!live || live.state !== "live" || this.status !== "playing") return this.emit();
    const pos = live.player.getCurrentTime() || 0;
    const dur = live.player.getDuration() || 0;
    const end = this.effectiveEnd(this.index, dur);
    if (!this.fadeTimer) {
      // party-proofing: someone may have bumped the volume or muted the tab's player
      if (live.player.isMuted()) live.player.unMute();
      if (live.player.getVolume() < 100) live.player.setVolume(100);
      const lead = this.opts.single ? 0 : FADE_MS / 1000;
      const now = Date.now();
      if (pos !== this.lastPos) {
        this.lastPos = pos;
        this.lastMoved = now;
      }
      if (dur > 0 && pos >= end - lead) this.next(this.opts.single ? 0 : FADE_MS);
      else if (navigator.onLine && now - this.lastMoved > STALL_MS) {
        this.lastMoved = now;
        this.next(this.opts.single ? 0 : QUICK_FADE_MS); // stuck buffering
      }
    }
    const left = this.cues.length - 1 - this.index;
    if (left <= ASK_FOR_MORE_AT && this.askedMoreAt !== this.cues.length) {
      this.askedMoreAt = this.cues.length;
      this.opts.onNeedMore();
    }
    this.emit();
  }

  private effectiveEnd(index: number, dur: number) {
    const cue = this.cues[index];
    const hard = dur > 0 ? dur - 1.5 : Number.POSITIVE_INFINITY;
    if (!cue || this.full.has(index) || cue.end === null) return hard;
    return Math.min(cue.end, hard);
  }

  // ---------- helpers ----------

  private liveDeck() {
    return this.live ? this.decks[this.live] : undefined;
  }

  private idleDeck() {
    if (this.opts.single) return undefined;
    return this.live === "A" ? this.decks.B : this.decks.A;
  }

  private heldCue(id: DeckId) {
    const d = this.decks[id];
    return d && d.state !== "empty" ? d.cueIndex : -1;
  }

  private nextPlayable(from: number) {
    for (let i = from + 1; i < this.cues.length; i++) if (!this.failed.has(i)) return i;
    return null;
  }

  private setStatus(s: EngineStatus) {
    this.status = s;
    this.lastMoved = Date.now();
    this.emit();
  }

  private emit() {
    const live = this.liveDeck();
    const cue = this.cues[this.index];
    const dur = live?.player.getDuration?.() || 0;
    this.snap = {
      status: this.status,
      index: this.index,
      liveDeck: this.live,
      position: live?.player.getCurrentTime?.() || 0,
      windowStart: cue?.entry ?? 0,
      windowEnd: cue ? Math.min(this.effectiveEnd(this.index, dur), dur || Number.POSITIVE_INFINITY) : 0,
      duration: dur,
      full: this.full.has(this.index),
      fading: !!this.fadeTimer,
      deckCue: { A: this.heldCue("A"), B: this.heldCue("B") },
    };
    for (const fn of this.listeners) fn(this.snap);
  }

  private onVisibility = () => {
    if (document.visibilityState === "visible" && this.status === "playing") this.requestWakeLock();
  };

  private async requestWakeLock() {
    try {
      const nav = navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> } };
      if (nav.wakeLock && !this.wakeLock) {
        this.wakeLock = await nav.wakeLock.request("screen");
        (this.wakeLock as unknown as EventTarget).addEventListener?.("release", () => (this.wakeLock = null));
      }
    } catch {
      // not supported or not allowed (e.g. battery saver); music still plays
    }
  }

  private releaseWakeLock() {
    this.wakeLock?.release().catch(() => {});
    this.wakeLock = null;
  }
}
