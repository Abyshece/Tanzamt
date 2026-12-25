"use client";

import { useEffect, useRef, useState } from "react";
import type { Dict } from "@/i18n";
import { fmt } from "@/i18n/format";
import { applyFeedback, droppedSongs, track } from "@/lib/feedback";
import { GENRES, LANGS, type Lang } from "@/lib/genres";
import type { Answers, Cue, SetResult } from "@/lib/set-builder";
import { Booth } from "./booth";
import { Wizard } from "./wizard";

const AVERAGE_FULL_SEC = 215;

async function fetchSet(body: { answers: Answers; exclude: string[]; seed?: number; offset?: number }): Promise<SetResult> {
  const r = await fetch("/api/set", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`set_failed_${r.status}`);
  const set = (await r.json()) as SetResult;
  return { ...set, cues: applyFeedback(set.cues) };
}

function minutes(cues: Cue[]) {
  return Math.round(cues.reduce((sum, c) => sum + ((c.end ?? c.len ?? AVERAGE_FULL_SEC) - c.entry), 0) / 60);
}

export function DjApp({ dict, lang, counts, hero, children }: {
  dict: Dict;
  lang: Lang;
  counts: Record<Lang, Record<string, number>>;
  hero: React.ReactNode;
  children?: React.ReactNode;
}) {
  const [answers, setAnswers] = useState<Answers>({ occasion: "party", langs: ["de", "en"], genres: [], moment: "peak", crowd: "medium" });
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [set, setSet] = useState<SetResult | null>(null);
  // the queue as the player knows it, so "more" can exclude everything already in it
  const live = useRef<SetResult | null>(null);

  // links from the song lists look like /de?g=ndw: open the wizard with that genre chosen
  useEffect(() => {
    const g = new URLSearchParams(window.location.search).get("g");
    const from = LANGS.filter((l) => (GENRES[l] as string[]).includes(g ?? ""));
    if (!g || !from.length) return;
    const id = requestAnimationFrame(() => {
      setAnswers((a) => ({ ...a, langs: from, genres: [g] }));
      setStep(3);
      document.getElementById("set")?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const build = async () => {
    setBusy(true);
    setError(false);
    try {
      const next = await fetchSet({ answers, exclude: droppedSongs() });
      live.current = next;
      setSet(next);
      track({ type: "set_built", value: `${answers.occasion}/${answers.langs.join("+")}/${answers.moment}` });
      window.scrollTo({ top: 0 });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const more = async () => {
    const cur = live.current;
    if (!cur) return [];
    const block = await fetchSet({
      answers,
      exclude: [...droppedSongs(), ...cur.cues.map((c) => c.id)],
      seed: cur.seed,
      offset: cur.offset,
    });
    const merged = { ...cur, cues: [...cur.cues, ...block.cues], offset: block.offset };
    live.current = merged;
    setSet(merged);
    return block.cues;
  };

  if (!set)
    return (
      <>
        <div className="grid items-start gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-14 lg:py-16">
          {hero}
          <Wizard
            dict={dict}
            counts={counts}
            answers={answers}
            setAnswers={setAnswers}
            step={step}
            setStep={setStep}
            busy={busy}
            error={error}
            onBuild={build}
          />
        </div>
        {children}
      </>
    );

  return (
    <div className="py-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-4xl sm:text-5xl">
            {dict.set.title}: {dict.occasions[answers.occasion]}
          </h1>
          <p className="mt-2 text-mute">{fmt(dict.set.count, { n: set.cues.length, min: minutes(set.cues) })}</p>
          {set.topUp > 0 && <p className="mt-1 text-mute">{fmt(dict.set.topUp, { pool: set.poolSize, n: set.topUp })}</p>}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setSet(null);
              setStep(0);
            }}
            className="min-h-11 cursor-pointer rounded-lg border border-line px-4 hover:border-mute"
          >
            {dict.set.change}
          </button>
          <button type="button" onClick={build} disabled={busy} className="min-h-11 cursor-pointer rounded-lg border border-line px-4 hover:border-mute disabled:opacity-60">
            {dict.set.reshuffle}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-a px-4 py-3">
          {dict.wizard.error}
        </p>
      )}
      {/* a new seed means a new set: remount so the old players are destroyed */}
      <Booth key={set.seed} dict={dict} lang={lang} cues={set.cues} onNeedMore={more} />
    </div>
  );
}
