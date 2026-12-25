"use client";

import { useRef } from "react";
import type { Dict } from "@/i18n";
import { GENRES, LANGS, MIN_GENRE_SONGS, type Lang } from "@/lib/genres";
import { CROWDS, MOMENTS, OCCASIONS } from "@/lib/occasions";
import type { Answers } from "@/lib/set-builder";

type Props = {
  dict: Dict;
  counts: Record<Lang, Record<string, number>>;
  answers: Answers;
  setAnswers: (a: Answers) => void;
  step: number;
  setStep: (n: number) => void;
  busy: boolean;
  error: boolean;
  onBuild: () => void;
};

const LAST = 4;

function Choice({
  on,
  onClick,
  title,
  note,
  className = "",
}: {
  on: boolean;
  onClick: () => void;
  title: string;
  note?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-12 cursor-pointer rounded-lg border px-4 py-3 text-left transition-colors ${
        on ? "border-ink bg-ink text-ground" : "border-line bg-raised hover:border-mute"
      } ${className}`}
    >
      <span className="block font-semibold leading-tight">{title}</span>
      {note && <span className={`mt-1 block text-sm leading-snug ${on ? "text-ground/75" : "text-mute"}`}>{note}</span>}
    </button>
  );
}

export function Wizard({ dict, counts, answers, setAnswers, step, setStep, busy, error, onBuild }: Props) {
  const w = dict.wizard;
  const heading = useRef<HTMLHeadingElement>(null);
  const go = (n: number) => {
    setStep(n);
    // move keyboard and screen reader focus to the new question
    requestAnimationFrame(() => heading.current?.focus());
  };

  const pickOccasion = (key: Answers["occasion"]) => {
    const o = OCCASIONS.find((x) => x.key === key)!;
    setAnswers({ ...answers, occasion: key, genres: [...o.genres], moment: o.moment });
    go(1);
  };
  const toggleLang = (l: Lang) => {
    const langs = answers.langs.includes(l) ? answers.langs.filter((x) => x !== l) : [...answers.langs, l];
    if (langs.length) setAnswers({ ...answers, langs });
  };
  const toggleGenre = (g: string) => {
    const genres = answers.genres.includes(g) ? answers.genres.filter((x) => x !== g) : [...answers.genres, g];
    setAnswers({ ...answers, genres });
  };

  const questions = [w.occasionQ, w.langQ, w.genreQ, w.momentQ, w.crowdQ];
  const visibleLangs = LANGS.filter((l) => answers.langs.includes(l));

  return (
    <section id="set" className="scroll-mt-6 rounded-2xl border border-line bg-panel p-5 sm:p-7">
      <ol className="mb-6 flex gap-1.5">
        {w.steps.map((label, i) => (
          <li key={label} className="flex-1">
            <button
              type="button"
              disabled={i >= step || busy}
              onClick={() => go(i)}
              aria-current={i === step ? "step" : undefined}
              className="w-full cursor-pointer text-left disabled:cursor-default"
            >
              <span className={`block h-1 rounded-full ${i <= step ? "bg-ink" : "bg-line"}`} />
              <span className={`mt-2 hidden text-sm sm:block ${i === step ? "text-ink" : "text-mute"}`}>{label}</span>
            </button>
          </li>
        ))}
      </ol>

      <h2 ref={heading} tabIndex={-1} className="display mb-5 text-3xl outline-none sm:text-4xl">
        {questions[step]}
      </h2>

      {step === 0 && (
        <div className="grid grid-cols-2 gap-2">
          {OCCASIONS.map((o) => (
            <Choice key={o.key} on={answers.occasion === o.key} onClick={() => pickOccasion(o.key)} title={dict.occasions[o.key]} />
          ))}
        </div>
      )}

      {step === 1 && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {LANGS.map((l) => (
              <Choice key={l} on={answers.langs.includes(l)} onClick={() => toggleLang(l)} title={dict.langs[l]} className="py-5" />
            ))}
          </div>
          <p className="mt-3 text-sm text-mute">{w.langHint}</p>
        </>
      )}

      {step === 2 && (
        <>
          {visibleLangs.map((l) => (
            <fieldset key={l} className="mb-5">
              <legend className="mb-2 text-sm text-mute">{dict.langs[l]}</legend>
              <div className="flex flex-wrap gap-2">
                {GENRES[l].map((g) => {
                  const n = counts[l][g] ?? 0;
                  const on = answers.genres.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleGenre(g)}
                      className={`min-h-11 cursor-pointer rounded-lg border px-3.5 py-2 text-left font-medium transition-colors ${
                        on ? "border-ink bg-ink text-ground" : "border-line bg-raised hover:border-mute"
                      }`}
                    >
                      {dict.genres[g]}{" "}
                      <span className={`text-sm font-normal ${on ? "text-ground/70" : "text-mute"}`}>
                        {n < MIN_GENRE_SONGS ? w.genreFew : n}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <p className="text-sm text-mute">{w.genreHint}</p>
        </>
      )}

      {step === 3 && (
        <div className="grid gap-2">
          {MOMENTS.map((m) => (
            <Choice key={m} on={answers.moment === m} onClick={() => setAnswers({ ...answers, moment: m })} title={dict.moments[m][0]} note={dict.moments[m][1]} />
          ))}
        </div>
      )}

      {step === 4 && (
        <div className="grid gap-2">
          {CROWDS.map((c) => (
            <Choice key={c} on={answers.crowd === c} onClick={() => setAnswers({ ...answers, crowd: c })} title={dict.crowds[c][0]} note={dict.crowds[c][1]} />
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-a px-4 py-3">
          {w.error}
        </p>
      )}

      {step > 0 && (
        <div className="mt-7 flex items-center justify-between gap-3">
          <button type="button" onClick={() => go(step - 1)} disabled={busy} className="min-h-12 cursor-pointer px-2 text-mute hover:text-ink">
            {w.back}
          </button>
          <button
            type="button"
            onClick={() => (step === LAST ? onBuild() : go(step + 1))}
            disabled={busy}
            className="min-h-12 cursor-pointer rounded-lg bg-a px-7 font-bold text-ground transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {busy ? w.building : step === LAST ? w.build : w.next}
          </button>
        </div>
      )}
    </section>
  );
}
