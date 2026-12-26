"use client";

import { useState } from "react";
import type { Dict } from "@/i18n";
import { savedSets } from "@/lib/saved-sets";
import type { Answers, Cue } from "@/lib/set-builder";
import { LiquidButton } from "./glass/liquid-button";
import { Sheet } from "./glass/sheet";
import { Icon, type IconName } from "./icon";

export type Played = { key: number; cue: Cue; skipped: boolean };

function SaveSet({ dict, answers, cues }: { dict: Dict; answers: Answers; cues: Cue[] }) {
  const t = dict.more;
  const [name, setName] = useState(() => {
    const day = new Intl.DateTimeFormat(dict.nav.otherLang === "en" ? "de-DE" : "en-GB", { day: "numeric", month: "long" }).format(new Date());
    return `${dict.occasions[answers.occasion]}, ${day}`;
  });
  const [state, setState] = useState<"new" | "saved" | "failed">("new");
  return (
    <form
      className="group"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) setState(savedSets.save({ name: name.trim().slice(0, 60), answers, cues }) ? "saved" : "failed");
      }}
    >
      <label>
        <h3>{t.save}</h3>
        <span className="sr-only">{t.name}</span>
        <input
          className="field"
          value={name}
          maxLength={60}
          onChange={(e) => {
            setName(e.target.value);
            setState("new");
          }}
        />
      </label>
      <div className="mt-3 flex items-center gap-3">
        <LiquidButton type="submit" look="flat" disabled={!name.trim() || state === "saved"}>
          <Icon name={state === "saved" ? "check" : "bookmark-simple"} />
          {t.saveShort}
        </LiquidButton>
        <span role="status" className="text-mute">
          {state === "saved" ? t.saved : state === "failed" ? t.saveFailed : ""}
        </span>
      </div>
    </form>
  );
}

export function MoreSheet({ dict, answers, cues, onClose, onShuffle, onSummary, onSets, onEnd }: {
  dict: Dict;
  answers: Answers;
  cues: Cue[];
  onClose: () => void;
  onShuffle: () => void;
  onSummary: () => void;
  onSets: () => void;
  onEnd: () => void;
}) {
  const t = dict.more;
  const item = (icon: IconName, label: string, onClick: () => void) => (
    <li>
      <button type="button" className="row" onClick={onClick}>
        <Icon name={icon} className="text-2xl text-mute" />
        <b className="flex-1">{label}</b>
      </button>
    </li>
  );
  return (
    <Sheet title={t.title} close={dict.player.close} onClose={onClose} beside>
      <ul className="rows">
        {item("shuffle", t.shuffle, onShuffle)}
        {item("clock-counter-clockwise", t.summary, onSummary)}
        {item("bookmark-simple", dict.setup.mySets, onSets)}
        {item("flag-checkered", t.end, onEnd)}
      </ul>
      <SaveSet dict={dict} answers={answers} cues={cues} />
      <p className="mt-6 hidden text-mute lg:block">{t.keys}</p>
    </Sheet>
  );
}

export function SummarySheet({ dict, played, seconds, ended, answers, cues, onClose, onNew }: {
  dict: Dict;
  played: Played[];
  seconds: number;
  ended: boolean;
  answers: Answers;
  cues: Cue[];
  onClose: () => void;
  onNew: () => void;
}) {
  const t = dict.summary;
  const skipped = played.filter((p) => p.skipped).length;
  const fact = (n: number, label: string) => (
    <div>
      <dt>{label}</dt>
      <dd>{n}</dd>
    </div>
  );
  return (
    <Sheet
      title={ended ? t.ended : t.title}
      close={dict.player.close}
      onClose={onClose}
      beside
      actions={
        ended ? (
          <LiquidButton look="flat-tint" onClick={onNew}>
            {t.fresh}
          </LiquidButton>
        ) : undefined
      }
    >
      <dl className="facts" data-big="true">
        {fact(played.length - skipped, t.played)}
        {fact(skipped, t.skipped)}
        {fact(Math.round(seconds / 60), t.minutes)}
      </dl>
      {ended && <SaveSet dict={dict} answers={answers} cues={cues} />}
      <ol className="rows mt-4">
        {played.map((p) => (
          <li key={p.key}>
            <span className="row">
              <span className="row-text">
                <b>{p.cue.title}</b>
                <span>{p.cue.artist}</span>
              </span>
              {p.skipped && <span className="row-time">{t.skip}</span>}
            </span>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
