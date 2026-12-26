"use client";

import { useState } from "react";
import type { Dict } from "@/i18n";
import { GENRES, LANGS, type GenreKey } from "@/lib/genres";
import { CROWDS, MOMENTS, occasionOf } from "@/lib/occasions";
import type { Answers } from "@/lib/set-builder";
import { LiquidButton } from "./glass/liquid-button";
import { LiquidTabs } from "./glass/liquid-tabs";
import { Sheet } from "./glass/sheet";
import { langChoice, langOptions, langsOf } from "./setup";

const ARTISTS_SHOWN = 8;
const plain = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

/** Everything about the music in one place: before the party, and while it runs. */
export function VibeSheet({ dict, answers, artists, action, playing, onClose, onApply }: {
  dict: Dict;
  answers: Answers;
  artists: string[];
  action: string;
  playing?: boolean;
  onClose: () => void;
  onApply: (a: Answers) => void;
}) {
  const t = dict.vibe;
  const [a, setA] = useState(answers);
  const [q, setQ] = useState("");
  const kinds = playing ? occasionOf(a.occasion).kinds : undefined;
  const genres = [...new Set(LANGS.filter((l) => a.langs.includes(l)).flatMap((l) => GENRES[l]))];
  const picked = a.artists ?? [];
  const found = artists.filter((x) => !picked.includes(x) && plain(x).includes(plain(q.trim()))).slice(0, Math.max(3, ARTISTS_SHOWN - picked.length));
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

  const chip = (key: string, label: string, on: boolean, onClick: () => void) => (
    <LiquidButton key={key} look="flat" aria-pressed={on} onClick={onClick} className="chip">
      {label}
    </LiquidButton>
  );

  return (
    <Sheet
      title={playing ? t.change : t.title}
      close={dict.player.close}
      onClose={onClose}
      beside={playing}
      actions={
        <LiquidButton
          look="flat-tint"
          onClick={() => {
            onApply(a);
            onClose();
          }}
        >
          {action}
        </LiquidButton>
      }
    >
      {kinds && (
        <section className="group">
          <h3>{dict.setup.partOf[a.occasion as keyof typeof dict.setup.partOf]}</h3>
          <div className="chips">{kinds.map((k) => chip(k.key, dict.kinds[k.key], a.kind === k.key, () => setA({ ...a, kind: k.key, genres: [...k.genres], moment: k.moment })))}</div>
        </section>
      )}
      <section className="group">
        <h3>{t.mood}</h3>
        <div className="chips">{MOMENTS.map((m) => chip(m, dict.moments[m][0], a.moment === m, () => setA({ ...a, moment: m })))}</div>
        <p>{dict.moments[a.moment][1]}</p>
      </section>
      <section className="group">
        <h3>{t.guests}</h3>
        <LiquidTabs flat label={t.guests} options={CROWDS.map((c) => ({ value: c, label: dict.crowds[c][0] }))} value={a.crowd} onChange={(crowd) => setA({ ...a, crowd })} />
        <p>{dict.crowds[a.crowd][1]}</p>
      </section>
      {playing && (
        <section className="group">
          <h3>{dict.setup.language}</h3>
          <LiquidTabs flat label={dict.setup.language} options={langOptions(dict)} value={langChoice(a.langs)} onChange={(c) => setA({ ...a, langs: langsOf(c) })} />
        </section>
      )}
      <section className="group">
        <h3>{t.music}</h3>
        <div className="chips">{genres.map((g: GenreKey) => chip(g, dict.genres[g], a.genres.includes(g), () => setA({ ...a, genres: toggle(a.genres, g) })))}</div>
        <p>{t.musicHint}</p>
      </section>
      <section className="group">
        <h3>{t.artists}</h3>
        <input type="search" className="field" placeholder={t.artistsSearch} aria-label={t.artistsSearch} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips mt-3">
          {picked.map((x) => chip(x, x, true, () => setA({ ...a, artists: toggle(picked, x) })))}
          {found.map((x) =>
            chip(x, x, false, () => {
              setA({ ...a, artists: toggle(picked, x) });
              setQ("");
            }),
          )}
        </div>
        <p>{t.artistsHint}</p>
      </section>
    </Sheet>
  );
}
