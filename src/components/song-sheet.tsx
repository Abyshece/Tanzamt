"use client";

import type { Dict } from "@/i18n";
import { fmt } from "@/i18n/format";
import { END_STEP, ENTRY_STEP } from "@/lib/feedback";
import { MIN_TUNED } from "@/lib/fit";
import { fmtTime, type GenreKey } from "@/lib/genres";
import type { QueueCue } from "@/lib/player-engine";
import { LiquidButton } from "./glass/liquid-button";
import { LiquidToggle } from "./glass/liquid-toggle";
import { Sheet } from "./glass/sheet";
import { Icon } from "./icon";
import { Strip } from "./strip";

/** Everything you can do with one song. `live`: it is the one playing now. */
export function SongSheet({ dict, cue, live, full, onClose, onPlay, onNext, onRemove, onFull, onTune, onListen }: {
  dict: Dict;
  cue: QueueCue;
  live: boolean;
  full: boolean;
  onClose: () => void;
  onPlay: () => void;
  /** null while nothing plays yet */
  onNext: (() => void) | null;
  onRemove: (() => void) | null;
  onFull: (on: boolean) => void;
  onTune: ((by: { entry?: number; end?: number }) => void) | null;
  onListen: () => void;
}) {
  const t = dict.song;
  const end = cue.end ?? cue.len;
  const length = end === null ? Infinity : end - cue.entry;
  const step = (what: string, time: string, by: "entry" | "end", n: number, less: boolean, more: boolean) => (
    <div className="stepper">
      <span>{what}</span>
      <LiquidButton look="flat" round disabled={!less} aria-label={fmt(t.earlier, { what, n })} onClick={() => onTune!({ [by]: -n })}>
        <Icon name="minus" />
      </LiquidButton>
      <output>{time}</output>
      <LiquidButton look="flat" round disabled={!more} aria-label={fmt(t.later, { what, n })} onClick={() => onTune!({ [by]: n })}>
        <Icon name="plus" />
      </LiquidButton>
    </div>
  );
  return (
    <Sheet
      title={cue.title}
      close={dict.player.close}
      onClose={onClose}
      beside
      actions={
        live ? undefined : (
          <>
            {onNext && (
              <LiquidButton look="flat" onClick={onNext}>
                <Icon name="queue" />
                {t.playNext}
              </LiquidButton>
            )}
            <LiquidButton look="flat-tint" onClick={onPlay}>
              <Icon name="play" />
              {t.playNow}
            </LiquidButton>
          </>
        )
      }
    >
      <p className="text-lg text-mute">{cue.artist}</p>
      <dl className="facts">
        {cue.genre && (
          <div>
            <dt>{t.genre}</dt>
            <dd>{dict.genres[cue.genre as GenreKey]}</dd>
          </div>
        )}
        {cue.year > 0 && (
          <div>
            <dt>{t.year}</dt>
            <dd>{cue.year}</dd>
          </div>
        )}
        {cue.energy > 0 && (
          <div>
            <dt>{t.energy}</dt>
            <dd>{fmt(t.energyOf, { n: cue.energy })}</dd>
          </div>
        )}
      </dl>
      <section className="group">
        <h3>{t.part}</h3>
        <Strip entry={cue.entry} end={full ? null : cue.end} len={cue.len} />
        {live && (
          <div className="mt-4 flex items-center justify-between gap-4">
            <span className="font-semibold">{t.full}</span>
            <LiquidToggle label={t.full} on={full} onChange={onFull} />
          </div>
        )}
        {onTune && (
          <>
            {step(t.in, fmtTime(cue.entry), "entry", ENTRY_STEP, cue.entry > 0, length - ENTRY_STEP >= MIN_TUNED)}
            {step(t.out, end === null ? "–" : fmtTime(end), "end", END_STEP, end !== null && length - END_STEP >= MIN_TUNED, cue.end !== null)}
          </>
        )}
        <p>
          {!cue.sure && `${t.unsure} `}
          {onTune && t.tuneHint}
        </p>
      </section>
      <div className="mt-5 flex flex-wrap gap-3">
        {live && (
          <LiquidButton look="flat" onClick={onListen}>
            <Icon name="play" />
            {t.listen}
          </LiquidButton>
        )}
        {!live && onRemove && (
          <LiquidButton look="flat" onClick={onRemove}>
            <Icon name="trash" />
            {t.remove}
          </LiquidButton>
        )}
      </div>
    </Sheet>
  );
}
