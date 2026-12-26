"use client";

import { useEffect, useRef, useState } from "react";
import type { Dict } from "@/i18n";
import { applyFeedback, droppedSongs, track } from "@/lib/feedback";
import { GENRES, LANGS, type Lang } from "@/lib/genres";
import { lookStore } from "@/lib/look-store";
import { lookOf, occasionOf } from "@/lib/occasions";
import { enqueue, type QueueCue } from "@/lib/player-engine";
import type { SavedSet } from "@/lib/saved-sets";
import type { Answers, Cue, SetResult, Taste } from "@/lib/set-builder";
import { Player } from "./player";
import { Setup } from "./setup";

/** Asks the server for songs. `exclude`: what was played or is already waiting. */
export async function fetchSet(body: { answers: Answers; exclude: string[]; seed?: number; offset?: number; taste?: Taste }): Promise<SetResult> {
  const r = await fetch("/api/set", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, exclude: [...droppedSongs(), ...body.exclude] }),
  });
  if (!r.ok) throw new Error(`set_failed_${r.status}`);
  const set = (await r.json()) as SetResult;
  return { ...set, cues: applyFeedback(set.cues) };
}

/** `seed` and `offset` continue the set; a saved set has none until it runs out. */
export type PartySet = { id: number; cues: QueueCue[]; seed?: number; offset: number };

export function presetFor(key: Answers["occasion"]): Pick<Answers, "occasion" | "kind" | "genres" | "moment" | "crowd"> {
  const o = occasionOf(key);
  return { occasion: key, kind: undefined, genres: [...o.genres], moment: o.moment, crowd: o.crowd };
}

export function DjApp({ dict, lang, artists, about }: { dict: Dict; lang: Lang; artists: string[]; about: string }) {
  const [answers, setAnswers] = useState<Answers>({ ...presetFor("party"), langs: ["de", "en"], artists: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [set, setSet] = useState<PartySet | null>(null);
  const ids = useRef(0);

  const look = lookOf(answers.occasion, answers.kind);
  useEffect(() => {
    lookStore.set(look);
    return () => lookStore.set("day");
  }, [look]);

  const open = (cues: Cue[], more: Omit<PartySet, "id" | "cues">) => {
    setSet({ id: ++ids.current, cues: cues.map((c) => enqueue(c)), ...more });
    window.scrollTo({ top: 0 });
  };

  const build = async (a: Answers) => {
    setBusy(true);
    setError(false);
    try {
      const next = await fetchSet({ answers: a, exclude: [] });
      open(next.cues, { seed: next.seed, offset: next.offset });
      track({ type: "set_built", value: `${a.occasion}/${a.langs.join("+")}/${a.moment}` });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const openSaved = (s: SavedSet) => {
    setAnswers(s.answers);
    open(applyFeedback(s.cues), { offset: 0 });
  };

  // The song lists link here: /de?g=ndw picks that music, /de?g=ndw&play=1 plays it right away.
  const handled = useRef("");
  useEffect(() => {
    const query = window.location.search;
    const params = new URLSearchParams(query);
    const g = params.get("g") ?? "";
    const langs = LANGS.filter((l) => (GENRES[l] as string[]).includes(g));
    if (!langs.length || handled.current === query) return;
    const id = requestAnimationFrame(() => {
      handled.current = query;
      const next: Answers = { ...presetFor("party"), langs, genres: [g], artists: [] };
      setAnswers(next);
      if (params.has("play")) void build(next);
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the page is opened
  }, []);

  if (set)
    return (
      <Player
        key={set.id}
        dict={dict}
        lang={lang}
        set={set}
        answers={answers}
        setAnswers={setAnswers}
        artists={artists}
        onOpenSaved={openSaved}
        onNew={() => {
          setSet(null);
          window.scrollTo({ top: 0 });
        }}
      />
    );
  return <Setup dict={dict} answers={answers} setAnswers={setAnswers} artists={artists} about={about} busy={busy} error={error} onStart={() => void build(answers)} onOpenSaved={openSaved} />;
}
