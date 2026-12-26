"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Dict } from "@/i18n";
import { fmt } from "@/i18n/format";
import { giveConsent, hasConsent, isQuickSkip, noteSkip, noteTuning, track } from "@/lib/feedback";
import { fmtTime, SEASONAL, type GenreKey, type Lang } from "@/lib/genres";
import { enqueue, IDLE_SNAPSHOT, isIOS, PlayerEngine, type DeckId, type EngineEvent, type QueueCue } from "@/lib/player-engine";
import type { SavedSet } from "@/lib/saved-sets";
import type { Answers, Cue, Taste } from "@/lib/set-builder";
import { AddSheet } from "./add-sheet";
import { fetchSet, type PartySet } from "./dj-app";
import { LiquidButton } from "./glass/liquid-button";
import { LiquidSlider } from "./glass/liquid-slider";
import { LiquidToggle } from "./glass/liquid-toggle";
import { Sheet } from "./glass/sheet";
import { Icon } from "./icon";
import { MySets } from "./my-sets";
import { MoreSheet, SummarySheet, type Played } from "./party-sheets";
import { SongSheet } from "./song-sheet";
import { UpNext } from "./up-next";
import { VibeSheet } from "./vibe-sheet";

/** This many quick skips of the same kind of music, and there is less of it from then on. */
const SKIPS_TO_ADAPT = 2;

type Open = { sheet: "consent" | "sound" | "vibe" | "add" | "more" | "sets" | "summary" | "end" } | { sheet: "song"; uid: number };
type Message = { text: string; undo?: () => void };

/** Says what comes next and why, the way a DJ would. */
function agentLine(dict: Dict, now: QueueCue | undefined, next: QueueCue) {
  const t = dict.agent;
  let line = t.next;
  if (next.asked) line = t.wish;
  else if (now && next.year && now.year - next.year >= 15) line = t.past;
  else if (now?.energy && next.energy - now.energy >= 2) line = t.up;
  else if (now?.energy && now.energy - next.energy >= 2) line = t.down;
  else if (now && now.lang !== next.lang && next.genre !== SEASONAL && now.genre !== SEASONAL) line = t[next.lang];
  return fmt(line, { title: next.title, year: next.year });
}

/** One YouTube player, at the smallest size YouTube allows. The engine puts the player into it. */
function Tile({ id, mount, live }: { id: DeckId; mount: React.RefObject<HTMLDivElement | null>; live: boolean }) {
  return (
    <div className="tile" data-deck={id} data-live={live}>
      <Icon name="disco-ball" className="tile-icon" />
      <div ref={mount} className="absolute inset-0" />
    </div>
  );
}

export function Player({ dict, lang, set, answers, setAnswers, artists, onOpenSaved, onNew }: {
  dict: Dict;
  lang: Lang;
  set: PartySet;
  answers: Answers;
  setAnswers: (a: Answers) => void;
  artists: string[];
  onOpenSaved: (s: SavedSet) => void;
  onNew: () => void;
}) {
  const p = dict.player;
  const mountA = useRef<HTMLDivElement>(null);
  const mountB = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<PlayerEngine | null>(null);
  const [creating, setCreating] = useState(false);
  const [single, setSingle] = useState(false);
  const [open, setOpen] = useState<Open | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [played, setPlayed] = useState<Played[]>([]);
  const [seconds, setSeconds] = useState(0);
  const messageTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mounted = useRef(false);
  const taste = useRef<Taste>({});
  const more = useRef({ seed: set.seed, offset: set.offset });

  const subscribe = useCallback((fn: () => void) => engine?.subscribe(fn) ?? (() => {}), [engine]);
  const snap = useSyncExternalStore(subscribe, () => engine?.snapshot ?? IDLE_SNAPSHOT, () => IDLE_SNAPSHOT);

  const queue: readonly QueueCue[] = snap.queue.length ? snap.queue : set.cues;
  const started = snap.index >= 0;
  const busy = creating || snap.status === "loading";

  const say = useCallback((text: string, undo?: () => void) => {
    setMessage({ text, undo });
    clearTimeout(messageTimer.current);
    messageTimer.current = setTimeout(() => setMessage(null), undo ? 9000 : 6000);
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

  // ---------- getting more or other songs ----------

  const latest = useRef({ answers, queue });
  useEffect(() => {
    latest.current = { answers, queue };
  });

  const topUp = async (e: PlayerEngine) => {
    const { answers, queue } = latest.current;
    const next = await fetchSet({ answers, exclude: queue.map((c) => c.id), ...more.current, taste: taste.current });
    more.current = { seed: next.seed, offset: next.offset };
    e.append(next.cues.map((c) => enqueue(c)));
  };

  /** Keeps what is playing and what guests asked for, and picks everything after that again. */
  const repick = async (e: PlayerEngine, a: Answers, done: string) => {
    try {
      const { queue, index } = e.snapshot;
      const stays = queue.filter((c, i) => i <= index || c.asked).map((c) => c.id);
      const next = await fetchSet({ answers: a, exclude: stays, offset: Math.max(0, index), taste: taste.current });
      more.current = { seed: next.seed, offset: next.offset };
      e.replaceUpcoming(next.cues.map((c) => enqueue(c)));
      say(done);
    } catch {
      say(dict.setup.error);
    }
  };

  const onEvent = (e: EngineEvent, engine: () => PlayerEngine | null) => {
    if (e.type === "play") {
      track({ type: "play", songId: e.cue.id });
      setPlayed((list) => [...list, { key: list.length, cue: e.cue, skipped: false }]);
    } else if (e.type === "skip") {
      track({ type: "skip", songId: e.cue.id, at: e.at });
      noteSkip(e.cue, e.at);
      setPlayed((list) => list.map((x, i) => (i === list.length - 1 ? { ...x, skipped: true } : x)));
      const { genre } = e.cue;
      const { answers } = latest.current;
      if (!genre || !isQuickSkip(e.cue, e.at) || (answers.genres.length === 1 && answers.genres[0] === genre)) return;
      taste.current[genre] = (taste.current[genre] ?? 0) - 1.5;
      const live = engine();
      if (live && taste.current[genre] === -1.5 * SKIPS_TO_ADAPT) void repick(live, answers, fmt(dict.vibe.less, { genre: dict.genres[genre as GenreKey] }));
    } else if (e.type === "error") track({ type: "error", songId: e.cue.id, value: e.code });
    else if (e.type === "unavailable") say(fmt(p.skippedBroken, { title: e.cue.title }));
    else if (e.type === "set_end") track({ type: "set_end" });
  };

  // ---------- starting ----------

  const boot = async (index = 0) => {
    setOpen(null);
    setCreating(true);
    const ios = isIOS();
    setSingle(ios);
    // YouTube replaces the element it gets, so hand it a throwaway child React doesn't track
    const slot = (host: HTMLDivElement | null) => {
      if (!host) return null;
      host.replaceChildren();
      return host.appendChild(document.createElement("div"));
    };
    try {
      let made: PlayerEngine | null = null;
      const e = await PlayerEngine.create(slot(mountA.current)!, ios ? null : slot(mountB.current), {
        single: ios,
        onEvent: (x) => onEvent(x, () => made),
        onNeedMore: () => (made ? topUp(made) : Promise.reject(new Error("not ready"))),
      });
      made = e;
      if (!mounted.current) return e.destroy();
      setEngine(e);
      if (ios) setOpen({ sheet: "sound" }); // iOS only allows sound from a fresh tap
      else e.start(set.cues, index);
    } catch {
      say(p.blocked);
    } finally {
      setCreating(false);
    }
  };

  const begin = (index = 0) => {
    if (creating) return;
    if (!engine) return hasConsent() ? void boot(index) : setOpen({ sheet: "consent" });
    engine.start([...queue], index);
    setOpen(null);
  };

  const onPlay = () => {
    if (engine && snap.status !== "idle" && snap.status !== "ended") engine.togglePause();
    else begin();
  };

  // "Start the music" was the tap, so go on without another one. Opened from a link there was
  // no tap yet, and browsers don't let a page make sound before that: wait for Play.
  const first = useRef(true);
  useEffect(() => {
    mounted.current = true;
    if (first.current) {
      first.current = false;
      const tapped = (navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true;
      if (tapped) queueMicrotask(() => begin());
    }
    return () => {
      mounted.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the set opens
  }, []);

  // ---------- while it plays ----------

  const on = snap.status === "playing" || snap.status === "loading";
  useEffect(() => {
    if (!on) return;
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
  }, [on, p.leave]);

  const sounding = snap.status === "playing";
  useEffect(() => {
    if (!sounding) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [sounding]);

  const current = started ? queue[snap.index] : undefined;
  const setFull = (full: boolean) => {
    engine?.setFull(full);
    if (full && current) {
      track({ type: "full", songId: current.id });
      if (current.genre) taste.current[current.genre] = Math.min(1, (taste.current[current.genre] ?? 0) + 0.5);
    }
  };

  const keys = useRef<(key: string) => boolean>(() => false);
  useEffect(() => {
    keys.current = (key) => {
      if (key === " " || key === "k") onPlay();
      else if (key === "s" && started) engine?.skip();
      else if (key === "f" && started) setFull(!snap.full);
      else if (key === "/" && started) setOpen({ sheet: "add" });
      else return false;
      return true;
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || document.querySelector("dialog[open]") || el.closest("input, textarea")) return;
      if (e.key === " " && el.closest("button, a")) return; // space presses the focused button
      if (keys.current(e.key.toLowerCase())) e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // What the live deck holds. Before the first song plays that is the one being loaded; before that, the planned one.
  const liveDeck: DeckId = snap.liveDeck ?? "A";
  const active = snap.deckCue.A >= 0 || snap.deckCue.B >= 0;
  const nowIndex = active ? Math.max(0, snap.deckCue[liveDeck]) : 0;
  const now = queue[nowIndex];
  const waiting = snap.deckCue[liveDeck === "A" ? "B" : "A"];
  const next = queue[waiting > nowIndex ? waiting : nowIndex + 1];
  const nowLen = (started && snap.duration) || now?.len || 0;
  const position = started ? snap.position : (now?.entry ?? 0);
  const nowEnd = started ? snap.windowEnd : (now?.end ?? nowLen);
  const left = started && !snap.fading && Number.isFinite(nowEnd) && nowEnd > position ? nowEnd - position : null;
  const upcoming = queue.slice(nowIndex + 1) as QueueCue[];

  const addSong = (cue: Cue) => {
    engine?.playNext(enqueue(cue, true));
    track({ type: "wish", songId: cue.id });
    setOpen(null);
    say(fmt(dict.add.added, { title: cue.title }));
  };
  const applyVibe = (a: Answers) => {
    setAnswers(a);
    track({ type: "vibe", value: `${a.moment}/${a.genres.join("+")}` });
    if (engine) void repick(engine, a, dict.vibe.applied);
  };

  const song = open?.sheet === "song" ? queue.find((c) => c.uid === open.uid) : undefined;
  const songIndex = song ? queue.indexOf(song) : -1;
  const close = () => setOpen(null);
  const hint = snap.status === "blocked" ? p.needsTap : snap.status === "ended" ? dict.summary.ended : single && started ? p.noFade : p.keepOpen;

  return (
    <div className="player" data-index={snap.index}>
      <div className="tiles">
        <Tile id="A" mount={mountA} live={liveDeck === "A"} />
        {!single && <Tile id="B" mount={mountB} live={liveDeck === "B"} />}
      </div>

      <div className="now">
        {now && (
          <>
            {!started && <p className="mb-2 text-mute">{p.startsWith}</p>}
            <h1 data-now className="display" data-long={now.title.length > 18}>
              {now.title}
            </h1>
            <button type="button" className="now-artist" aria-haspopup="dialog" onClick={() => setOpen({ sheet: "song", uid: now.uid })}>
              {now.artist}
              <Icon name="caret-right" />
            </button>
            <div className="mt-6">
              <LiquidSlider
                label={p.position}
                value={position}
                max={nowLen}
                from={now.entry}
                to={nowEnd || nowLen}
                text={fmtTime}
                disabled={!started}
                onSeek={(v) => engine?.seek(v)}
              />
              <p className="flex justify-between gap-4 text-mute">
                <span>{fmtTime(position)}</span>
                <span>
                  {left !== null
                    ? fmt(p.left, { time: fmtTime(left) })
                    : now.end === null
                      ? p.playsFull
                      : fmt(p.plays, { in: fmtTime(now.entry), out: fmtTime(now.end) })}
                </span>
              </p>
            </div>
            <div className="now-foot">
              {next && <p data-agent>{agentLine(dict, started ? now : undefined, next)}</p>}
              <div className="now-full">
                <span>{dict.song.full}</span>
                <LiquidToggle label={dict.song.full} on={snap.full} disabled={!started} onChange={setFull} />
              </div>
            </div>
            <p className="mt-5 text-mute">{hint}</p>
          </>
        )}
      </div>

      <section className="queue" aria-label={p.upNext}>
        <header>
          <h2>{p.upNext}</h2>
          <LiquidButton aria-haspopup="dialog" onClick={() => setOpen({ sheet: "vibe" })}>
            <Icon name="sliders-horizontal" />
            {dict.vibe.change}
          </LiquidButton>
        </header>
        <div className="queue-list">
          <UpNext dict={dict} cues={upcoming} onOpen={(c) => setOpen({ sheet: "song", uid: c.uid })} onMove={started ? (uid, to) => engine?.move(uid, nowIndex + 1 + to) : null} />
          <p className="px-3 py-4 text-mute">{p.refills}</p>
        </div>
      </section>

      <div className="dock">
        <div role="status" className="toast-place">
          {message && (
            <p className="toast">
              {message.text}
              {message.undo && (
                <button
                  type="button"
                  onClick={() => {
                    message.undo!();
                    setMessage(null);
                  }}
                >
                  {dict.sets.undo}
                </button>
              )}
            </p>
          )}
        </div>
        <div className="dock-buttons">
          <LiquidButton round aria-label={p.back} disabled={!started} onClick={() => engine?.back()}>
            <Icon name="rewind" />
          </LiquidButton>
          <LiquidButton look="tint" round className="dock-play" aria-label={busy ? p.loading : sounding ? p.pause : p.play} disabled={busy} data-busy={busy} onClick={onPlay}>
            <Icon name={sounding ? "pause" : "play"} />
          </LiquidButton>
          <LiquidButton round aria-label={p.skip} disabled={!started} onClick={() => engine?.skip()}>
            <Icon name="fast-forward" />
          </LiquidButton>
          <i />
          <LiquidButton round aria-label={dict.add.title} aria-haspopup="dialog" disabled={!started} onClick={() => setOpen({ sheet: "add" })}>
            <Icon name="plus" />
          </LiquidButton>
          <LiquidButton round aria-label={p.more} aria-haspopup="dialog" onClick={() => setOpen({ sheet: "more" })}>
            <Icon name="dots-three" />
          </LiquidButton>
        </div>
      </div>

      {open?.sheet === "consent" && (
        <Sheet
          title={p.consentTitle}
          close={p.close}
          onClose={close}
          actions={
            <>
              <LiquidButton look="flat" onClick={close}>
                {p.cancel}
              </LiquidButton>
              <LiquidButton
                look="flat-tint"
                data-start
                onClick={() => {
                  giveConsent();
                  void boot();
                }}
              >
                {p.consentAccept}
              </LiquidButton>
            </>
          }
        >
          <p className="text-mute">
            {p.consentText}{" "}
            <Link href={`/${lang}/datenschutz`} className="link" target="_blank">
              {dict.footer.privacy}
            </Link>
          </p>
        </Sheet>
      )}
      {open?.sheet === "sound" && (
        <Sheet
          title={dict.phone.soundTitle}
          close={p.close}
          onClose={close}
          beside
          actions={
            <LiquidButton look="flat-tint" onClick={() => begin()}>
              <Icon name="speaker-high" />
              {dict.setup.start}
            </LiquidButton>
          }
        >
          <p className="text-mute">{dict.phone.soundText}</p>
        </Sheet>
      )}
      {open?.sheet === "vibe" && (
        <VibeSheet dict={dict} answers={answers} artists={artists} action={started ? dict.vibe.apply : dict.vibe.done} playing onClose={close} onApply={applyVibe} />
      )}
      {open?.sheet === "add" && <AddSheet dict={dict} onClose={close} onAdd={addSong} />}
      {open?.sheet === "more" && (
        <MoreSheet
          dict={dict}
          answers={answers}
          cues={queue as QueueCue[]}
          onClose={close}
          onShuffle={() => {
            close();
            if (engine) void repick(engine, answers, dict.more.shuffled);
          }}
          onSummary={() => setOpen({ sheet: "summary" })}
          onSets={() => setOpen({ sheet: "sets" })}
          onEnd={() => {
            if (snap.status === "playing") engine?.togglePause();
            setOpen({ sheet: "end" });
          }}
        />
      )}
      {open?.sheet === "sets" && <MySets dict={dict} beside onClose={close} onOpen={onOpenSaved} />}
      {(open?.sheet === "summary" || open?.sheet === "end") && (
        <SummarySheet
          dict={dict}
          played={played}
          seconds={seconds}
          ended={open.sheet === "end"}
          answers={answers}
          cues={queue as QueueCue[]}
          onClose={close}
          onNew={onNew}
        />
      )}
      {song && (
        <SongSheet
          dict={dict}
          cue={song}
          live={started && songIndex === nowIndex}
          full={songIndex === nowIndex && snap.full}
          onClose={close}
          onPlay={() => {
            if (started) engine?.jumpTo(song.uid);
            else begin(songIndex);
            if (engine) close();
          }}
          onNext={
            started && songIndex > nowIndex + 1
              ? () => {
                  engine?.move(song.uid, nowIndex + 1);
                  close();
                }
              : null
          }
          onRemove={
            started
              ? () => {
                  engine?.remove(song.uid);
                  track({ type: "remove", songId: song.id });
                  close();
                  say(fmt(dict.song.removed, { title: song.title }), () => engine?.insert(song, songIndex));
                }
              : null
          }
          onFull={setFull}
          onTune={
            started && song.id.slice(0, 3) !== "yt-"
              ? (by) => {
                  engine?.retime(song.uid, by);
                  noteTuning(song.id, by);
                  track({ type: "tune", songId: song.id, value: `${by.entry ?? 0}/${by.end ?? 0}` });
                }
              : null
          }
          onListen={() => engine?.seek(song.entry)}
        />
      )}
    </div>
  );
}
