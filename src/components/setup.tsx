"use client";

import { useState, useSyncExternalStore } from "react";
import type { Dict } from "@/i18n";
import { fmt } from "@/i18n/format";
import type { Lang } from "@/lib/genres";
import { OCCASIONS, occasionOf, type OccasionKey } from "@/lib/occasions";
import { savedSets, type SavedSet } from "@/lib/saved-sets";
import type { Answers } from "@/lib/set-builder";
import { presetFor } from "./dj-app";
import { LiquidButton } from "./glass/liquid-button";
import { LiquidTabs } from "./glass/liquid-tabs";
import { Sheet } from "./glass/sheet";
import { Icon, type IconName } from "./icon";
import { MySets } from "./my-sets";
import { VibeSheet } from "./vibe-sheet";

const APPS: Record<OccasionKey, { icon: IconName; color: string }> = {
  party: { icon: "confetti", color: "#ff5a4e" },
  hochzeit: { icon: "heart", color: "#ff6b9d" },
  geburtstag: { icon: "cake", color: "#ff9f2e" },
  oktoberfest: { icon: "beer-stein", color: "#3f8cff" },
  karneval: { icon: "mask-happy", color: "#e2483d" },
  "apres-ski": { icon: "mountains", color: "#35b6e6" },
  weihnachtsfeier: { icon: "tree-evergreen", color: "#2fa866" },
  silvester: { icon: "champagne", color: "#d9a521" },
  abiball: { icon: "graduation-cap", color: "#5b6bff" },
  jga: { icon: "crown", color: "#e0559b" },
};

type LangChoice = Lang | "both";
export const langChoice = (langs: Lang[]): LangChoice => (langs.length === 2 ? "both" : langs[0]);
export const langsOf = (c: LangChoice): Lang[] => (c === "both" ? ["de", "en"] : [c]);
export const langOptions = (dict: Dict): { value: LangChoice; label: string }[] => [
  { value: "de", label: dict.langs.de },
  { value: "both", label: dict.setup.both },
  { value: "en", label: dict.langs.en },
];

/** Browsers inside other apps stop the music as soon as you leave them. */
function hostApp() {
  const ua = navigator.userAgent;
  const hit = [["Instagram", /Instagram/], ["Facebook", /FBAN|FBAV|FB_IAB/], ["Snapchat", /Snapchat/], ["LinkedIn", /LinkedInApp/], ["TikTok", /musical_ly|BytedanceWebview|TikTok/]].find(([, re]) => (re as RegExp).test(ua));
  return (hit?.[0] as string) ?? null;
}

export function Setup({ dict, answers, setAnswers, artists, about, busy, error, onStart, onOpenSaved }: {
  dict: Dict;
  answers: Answers;
  setAnswers: (a: Answers) => void;
  artists: string[];
  about: string;
  busy: boolean;
  error: boolean;
  onStart: () => void;
  onOpenSaved: (s: SavedSet) => void;
}) {
  const t = dict.setup;
  const [sheet, setSheet] = useState<"vibe" | "sets" | "browser" | null>(null);
  const [app, setApp] = useState("");
  const [copied, setCopied] = useState(false);
  const saved = useSyncExternalStore(savedSets.subscribe, savedSets.get, savedSets.server);
  const occasion = occasionOf(answers.occasion);

  const start = () => {
    const inside = hostApp();
    if (!inside) return onStart();
    setApp(inside);
    setSheet("browser");
  };

  return (
    <div className="setup">
      <h1 className="display">{t.question}</h1>

      <div className="apps">
        {OCCASIONS.map((o) => (
          <button key={o.key} type="button" aria-pressed={answers.occasion === o.key} onClick={() => setAnswers({ ...answers, ...presetFor(o.key) })} className="app">
            <span style={{ "--c": APPS[o.key].color } as React.CSSProperties}>
              <Icon name={APPS[o.key].icon} />
            </span>
            {dict.occasions[o.key]}
          </button>
        ))}
      </div>

      <div className="kinds">
        {occasion.kinds && (
          <fieldset>
            <legend>{t.partOf[occasion.key as keyof typeof t.partOf] ?? t.part}</legend>
            {occasion.kinds.map((k) => (
              <LiquidButton
                key={k.key}
                                aria-pressed={answers.kind === k.key}
                onClick={() => setAnswers(answers.kind === k.key ? { ...answers, ...presetFor(occasion.key) } : { ...answers, kind: k.key, genres: [...k.genres], moment: k.moment })}
              >
                {dict.kinds[k.key]}
              </LiquidButton>
            ))}
          </fieldset>
        )}
      </div>

      <div className="controls">
        <LiquidTabs label={t.language} options={langOptions(dict)} value={langChoice(answers.langs)} onChange={(c) => setAnswers({ ...answers, langs: langsOf(c) })} className="controls-lang" />
        <LiquidButton onClick={() => setSheet("vibe")} aria-haspopup="dialog" className="controls-vibe">
          <Icon name="sliders-horizontal" />
          {fmt(t.vibe, { mood: dict.moments[answers.moment][0], n: dict.crowds[answers.crowd][0].toLowerCase() })}
        </LiquidButton>
        <LiquidButton look="tint" onClick={start} disabled={busy} className="controls-start">
          <Icon name="play" />
          {busy ? t.building : t.start}
        </LiquidButton>
      </div>
      {error && (
        <p role="alert" className="mt-4 text-center font-semibold text-a-deep">
          {t.error}
        </p>
      )}
      {saved.length > 0 && (
        <LiquidButton look="clear" onClick={() => setSheet("sets")} aria-haspopup="dialog" className="mx-auto mt-5">
          <Icon name="bookmark-simple" />
          {t.mySets}
        </LiquidButton>
      )}
      <p className="setup-about">{about}</p>

      {sheet === "vibe" && (
        <VibeSheet dict={dict} answers={answers} artists={artists} action={dict.vibe.done} onClose={() => setSheet(null)} onApply={setAnswers} />
      )}
      {sheet === "sets" && <MySets dict={dict} onClose={() => setSheet(null)} onOpen={onOpenSaved} />}
      {sheet === "browser" && (
        <Sheet
          title={dict.phone.browserTitle}
          close={dict.player.close}
          onClose={() => setSheet(null)}
          actions={
            <>
              <LiquidButton
                look="flat"
                onClick={() => {
                  setSheet(null);
                  onStart();
                }}
              >
                {dict.phone.anyway}
              </LiquidButton>
              <LiquidButton
                look="flat-tint"
                onClick={() => {
                  navigator.clipboard?.writeText(window.location.href).then(() => setCopied(true), () => {});
                }}
              >
                {copied ? dict.phone.copied : dict.phone.copy}
              </LiquidButton>
            </>
          }
        >
          <p className="text-mute">{fmt(dict.phone.browserText, { app })}</p>
        </Sheet>
      )}
    </div>
  );
}
