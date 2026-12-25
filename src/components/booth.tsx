"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Dict } from "@/i18n";
import { fmt } from "@/i18n/format";
import { giveConsent, hasConsent, noteCameInLate, noteCutEarly, noteSkip, track } from "@/lib/feedback";
import { fmtTime, type Lang } from "@/lib/genres";
import { isIOS, PlayerEngine, type DeckId, type EngineEvent, type EngineSnapshot } from "@/lib/player-engine";
import type { Cue } from "@/lib/set-builder";
import { Strip } from "./strip";

const IDLE: EngineSnapshot = {
  status: "idle",
  index: -1,
  liveDeck: null,
  position: 0,
  windowStart: 0,
  windowEnd: 0,
  duration: 0,
  full: false,
  fading: false,
  deckCue: { A: -1, B: -1 },
};
/** Right after a change, "cut out too early" means the song before this one. */
const JUST_CHANGED_SEC = 12;

const deckFor = (i: number): DeckId => (i % 2 === 0 ? "A" : "B");

const Row = memo(function Row({ cue, index, state, dict, onJump }: {
  cue: Cue;
  index: number;
  state: "past" | "live" | "next";
  dict: Dict;
  onJump: ((i: number) => void) | null;
}) {
  const deck = deckFor(index);
  const body = (
    <>
      <span className="w-7 shrink-0 pt-0.5 text-right text-sm text-mute">{index + 1}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0">
            <span className="font-semibold">{cue.title}</span> <span className="text-mute">{cue.artist}</span>
          </span>
          <span className="shrink-0 text-sm text-mute">
            {fmtTime(cue.entry)}–{cue.end === null ? (cue.len ? fmtTime(cue.len) : dict.set.full) : fmtTime(cue.end)}
          </span>
        </span>
        <span className="mt-2 block">
          <Strip entry={cue.entry} end={cue.end} len={cue.len} deck={deck} />
        </span>
        {!cue.sure && <span className="mt-1 block text-sm text-mute">{dict.set.unsure}</span>}
      </span>
    </>
  );
  const cls = `flex w-full gap-3 rounded-lg px-2 py-3 text-left ${state === "live" ? "bg-raised" : ""} ${state === "past" ? "opacity-50" : ""}`;
  return (
    <li aria-current={state === "live" ? "true" : undefined}>
      {onJump ? (
        <button type="button" onClick={() => onJump(index)} className={`${cls} cursor-pointer hover:bg-raised`}>
          {body}
        </button>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
});

/** One YouTube player, at the smallest size YouTube allows. The player itself is mounted by the engine. */
function Tile({ id, mount, live, ready }: { id: DeckId; mount: React.RefObject<HTMLDivElement | null>; live: boolean; ready: boolean }) {
  const color = `var(--color-${id === "A" ? "a" : "b"})`;
  return (
    <div className="tile overflow-hidden rounded-xl" data-deck={id} data-live={live}>
      {!ready && (
        <span aria-hidden="true" className="display absolute inset-0 grid place-content-center text-8xl opacity-40" style={{ color }}>
          {id}
        </span>
      )}
      {/* the engine puts the YouTube iframe in here */}
      <div ref={mount} className="absolute inset-0" />
    </div>
  );
}

export function Booth({ dict, lang, cues: planned, onNeedMore }: {
  dict: Dict;
  lang: Lang;
  cues: Cue[];
  /** loads the next block; resolves with the new cues so the engine can queue them */
  onNeedMore: () => Promise<Cue[]>;
}) {
  const p = dict.player;
  const mountA = useRef<HTMLDivElement>(null);
  const mountB = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<PlayerEngine | null>(null);
  const [asking, setAsking] = useState(false);
  const [creating, setCreating] = useState(false);
  const [single, setSingle] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // cues whose window was corrected once the real video length was known
  const [fitted, setFitted] = useState<Record<number, Cue>>({});
  const cues = planned.map((c, i) => fitted[i] ?? c);
  const messageTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const subscribe = useCallback((fn: () => void) => engine?.subscribe(fn) ?? (() => {}), [engine]);
  const snap = useSyncExternalStore(subscribe, () => engine?.snapshot ?? IDLE, () => IDLE);

  const say = useCallback((text: string) => {
    setMessage(text);
    clearTimeout(messageTimer.current);
    messageTimer.current = setTimeout(() => setMessage(null), 6000);
  }, []);

  // Next.js keeps this page alive when you navigate away, so forget the destroyed engine:
  // coming back and pressing Play then creates a new one.
  useEffect(() => {
    if (!engine) return;
    return () => {
      engine.destroy();
      setEngine(null);
    };
  }, [engine]);

  const playing = snap.status === "playing" || snap.status === "loading";
  useEffect(() => {
    if (!playing) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    // links inside the app don't trigger beforeunload
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href]");
      if (!a || a.getAttribute("target") === "_blank" || e.metaKey || e.ctrlKey) return;
      if (!window.confirm(p.leave)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", onClick, true);
    };
  }, [playing, p.leave]);

  const onEvent = (e: EngineEvent) => {
    if (e.type === "play") track({ type: "play", songId: e.cue.id });
    else if (e.type === "skip") {
      track({ type: "skip", songId: e.cue.id, at: e.at });
      noteSkip(e.cue, e.at);
    } else if (e.type === "error") track({ type: "error", songId: e.cue.id, value: e.code });
    else if (e.type === "fitted") setFitted((f) => ({ ...f, [e.index]: e.cue }));
    else if (e.type === "unavailable") say(fmt(p.skippedBroken, { title: e.cue.title }));
    else if (e.type === "set_end") track({ type: "set_end" });
  };

  const boot = async () => {
    setAsking(false);
    setCreating(true);
    // the consent box sits below the player; bring the player back on screen before it starts
    stage.current?.scrollIntoView({ block: "start" });
    const ios = isIOS();
    setSingle(ios);
    // YouTube replaces the element it gets, so hand it a throwaway child React doesn't track
    const slot = (host: HTMLDivElement | null) => {
      if (!host) return null;
      host.replaceChildren();
      return host.appendChild(document.createElement("div"));
    };
    try {
      const e = await PlayerEngine.create(slot(mountA.current)!, ios ? null : slot(mountB.current), {
        single: ios,
        onEvent,
        onNeedMore: () => {
          onNeedMore().then((more) => more.length && e.append(more)).catch(() => {});
        },
      });
      setEngine(e);
      if (ios) say(p.tapToStart); // iOS only allows sound from a fresh tap
      else e.start(cues);
    } catch {
      say(p.blocked);
    } finally {
      setCreating(false);
    }
  };

  const onPlay = () => {
    if (creating) return;
    if (!engine) return hasConsent() ? void boot() : setAsking(true);
    if (snap.status === "idle" || snap.status === "ended") engine.start(cues);
    else engine.togglePause();
  };
  const started = snap.index >= 0;
  const jump = useCallback((i: number) => engine?.jumpTo(i), [engine]);

  const current = cues[snap.index];
  const cutEarly = () => {
    const justChanged = snap.position - snap.windowStart < JUST_CHANGED_SEC && snap.index > 0;
    const cue = justChanged ? cues[snap.index - 1] : current;
    if (!cue) return;
    noteCutEarly(cue);
    track({ type: "cut_early", songId: cue.id });
    say(`${cue.title}: ${p.thanks}`);
  };
  const cameInLate = () => {
    if (!current) return;
    noteCameInLate(current);
    track({ type: "cut_late", songId: current.id });
    say(`${current.title}: ${p.thanks}`);
  };

  // What the live deck holds. Before the first song plays that is the one being loaded; before that, the planned one.
  const liveDeck: DeckId = snap.liveDeck ?? "A";
  const active = snap.deckCue.A >= 0 || snap.deckCue.B >= 0;
  const nowIndex = active ? snap.deckCue[liveDeck] : 0;
  const now = cues[nowIndex];
  const waiting = snap.deckCue[liveDeck === "A" ? "B" : "A"];
  const next = cues[waiting > nowIndex ? waiting : nowIndex + 1];
  const liveColor = `var(--color-${liveDeck === "A" ? "a" : "b"})`;
  const nowEnd = snap.full ? null : (now?.end ?? null);
  const nowLen = started && snap.duration ? snap.duration : (now?.len ?? null);
  const left = started && !snap.fading && snap.windowEnd > snap.position ? snap.windowEnd - snap.position : null;

  const mainLabel = snap.status === "playing" ? p.pause : snap.status === "loading" || creating ? p.loading : p.play;
  const small = "min-h-11 cursor-pointer rounded-lg border border-line px-3 py-2 text-sm hover:border-mute disabled:cursor-default disabled:opacity-40 disabled:hover:border-line";

  return (
    <>
      <div ref={stage} className="booth scroll-mt-4">
        <div className="now min-w-0">
          <p style={{ color: liveColor }}>
            {fmt(p.deck, { id: liveDeck })} <span className="text-mute">{started ? p.nowPlaying : p.startsWith}</span>
          </p>
          {now && (
            <>
              <p data-now className={`display mt-2 pb-1 [overflow-wrap:anywhere] ${now.title.length > 20 ? "text-5xl md:text-7xl lg:text-8xl" : "text-6xl md:text-8xl lg:text-9xl"}`}>
                {now.title}
              </p>
              <p className="mt-2 text-xl text-mute">{now.artist}</p>
              <div className="mt-6">
                <Strip big entry={now.entry} end={nowEnd} len={nowLen} deck={liveDeck} position={started ? snap.position : undefined} />
              </div>
              <p className="mt-2 flex justify-between gap-4 text-mute">
                <span>
                  {fmtTime(started ? snap.position : now.entry)}
                  {nowLen ? ` / ${fmtTime(nowLen)}` : ""}
                </span>
                <span>{nowEnd === null ? p.playsFull : fmt(p.window, { in: fmtTime(now.entry), out: fmtTime(nowEnd) })}</span>
              </p>
            </>
          )}
        </div>

        <div className="tiles">
          <Tile id="A" mount={mountA} live={liveDeck === "A"} ready={!!engine} />
          {!single && <Tile id="B" mount={mountB} live={liveDeck === "B"} ready={!!engine} />}
          {next && (
            <div className="next min-w-0">
              <p className="text-mute">{left === null ? p.upNext : fmt(p.upNextIn, { time: fmtTime(left) })}</p>
              <p className="display mt-1 line-clamp-3 pb-0.5 text-2xl">{next.title}</p>
              <p className="line-clamp-2 text-mute">{next.artist}</p>
            </div>
          )}
        </div>

        <div className="mixer grid gap-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onPlay}
              disabled={creating || snap.status === "loading"}
              className="min-h-16 cursor-pointer rounded-xl bg-a px-4 text-xl font-bold text-ground hover:opacity-90 disabled:cursor-default disabled:opacity-60"
            >
              {mainLabel}
            </button>
            <button
              type="button"
              onClick={() => engine?.skip()}
              disabled={!started}
              className="min-h-16 cursor-pointer rounded-xl bg-raised px-4 text-xl font-semibold hover:bg-line disabled:cursor-default disabled:opacity-40"
            >
              {p.skip}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <button type="button" className={small} disabled={!started} onClick={() => engine?.back()}>
              {p.back}
            </button>
            <button
              type="button"
              className={`${small} ${snap.full ? "border-ink" : ""}`}
              disabled={!started}
              aria-pressed={snap.full}
              onClick={() => {
                engine?.setFull(!snap.full);
                if (!snap.full && current) track({ type: "full", songId: current.id });
              }}
            >
              {snap.full ? p.playingFull : p.playFull}
            </button>
            <button type="button" className={small} disabled={!started} onClick={cameInLate}>
              {p.cutLate}
            </button>
            <button type="button" className={small} disabled={!started} onClick={cutEarly}>
              {p.cutEarly}
            </button>
          </div>
        </div>
      </div>

      <p role="status" className="mt-2 min-h-6 text-mute">
        {message ?? (snap.status === "ended" ? p.ended : single ? p.iosNote : started ? p.keepOpen : "")}
      </p>

      {asking && (
        <div role="dialog" aria-modal="false" aria-labelledby="consent-title" className="mt-2 rounded-xl border border-ink bg-panel p-5">
          <h2 id="consent-title" className="text-lg font-bold">
            {p.consentTitle}
          </h2>
          <p className="mt-2 max-w-[65ch] text-mute">
            {p.consentText}{" "}
            <Link href={`/${lang}/datenschutz`} className="text-ink underline underline-offset-4" target="_blank">
              {dict.footer.privacy}
            </Link>
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              autoFocus
              onClick={() => {
                giveConsent();
                void boot();
              }}
              className="min-h-12 cursor-pointer rounded-lg bg-a px-6 font-bold text-ground hover:opacity-90"
            >
              {p.consentAccept}
            </button>
            <button type="button" onClick={() => setAsking(false)} className="min-h-12 cursor-pointer px-3 text-mute hover:text-ink">
              {p.consentDecline}
            </button>
          </div>
        </div>
      )}

      <ol className="mt-8 grid gap-x-8 lg:grid-cols-2">
        {cues.map((cue, i) => (
          <Row
            key={`${i}-${cue.id}`}
            cue={cue}
            index={i}
            state={i === snap.index ? "live" : i < snap.index ? "past" : "next"}
            dict={dict}
            onJump={started ? jump : null}
          />
        ))}
      </ol>
      <p className="mt-4 text-mute">{dict.set.more}</p>
    </>
  );
}
