"use client";

import { useState, useSyncExternalStore } from "react";
import type { Dict } from "@/i18n";
import { fmt } from "@/i18n/format";
import { savedSets, type SavedSet } from "@/lib/saved-sets";
import { LiquidButton } from "./glass/liquid-button";
import { Sheet } from "./glass/sheet";
import { Icon } from "./icon";

export function MySets({ dict, beside, onClose, onOpen }: { dict: Dict; beside?: boolean; onClose: () => void; onOpen: (s: SavedSet) => void }) {
  const t = dict.sets;
  const sets = useSyncExternalStore(savedSets.subscribe, savedSets.get, savedSets.server);
  const [gone, setGone] = useState<SavedSet | null>(null);
  const date = new Intl.DateTimeFormat(dict.nav.otherLang === "en" ? "de-DE" : "en-GB", { day: "numeric", month: "long" });
  return (
    <Sheet title={dict.setup.mySets} close={dict.player.close} onClose={onClose} beside={beside}>
      {!sets.length && !gone && <p className="text-mute">{t.empty}</p>}
      <ul className="rows">
        {sets.map((s) => (
          <li key={s.id}>
            <button type="button" className="row" aria-label={fmt(t.play, { name: s.name })} onClick={() => onOpen(s)}>
              <span className="row-text">
                <b>{s.name}</b>
                <span>{fmt(t.info, { n: s.cues.length, date: date.format(s.at) })}</span>
              </span>
              <Icon name="play" className="text-xl" />
            </button>
            <LiquidButton
              look="flat"
              round
              aria-label={fmt(t.remove, { name: s.name })}
              onClick={() => {
                savedSets.remove(s.id);
                setGone(s);
              }}
            >
              <Icon name="trash" />
            </LiquidButton>
          </li>
        ))}
      </ul>
      {gone && (
        <p role="status" className="mt-4 flex items-center gap-4 text-mute">
          {t.removed}
          <button
            type="button"
            className="link"
            onClick={() => {
              savedSets.restore(gone);
              setGone(null);
            }}
          >
            {t.undo}
          </button>
        </p>
      )}
    </Sheet>
  );
}
