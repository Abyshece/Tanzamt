"use client";

import { useEffect, useState } from "react";
import type { Dict } from "@/i18n";
import { fmt } from "@/i18n/format";
import { applyFeedback } from "@/lib/feedback";
import type { Cue } from "@/lib/set-builder";
import { Sheet } from "./glass/sheet";
import { Icon } from "./icon";

/** The video ID in any common form of YouTube link. */
export function youTubeId(text: string) {
  return text.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:\S*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?![\w-])/)?.[1] ?? null;
}

type Found = { q: string; songs: Cue[]; bad?: boolean };

/** Guests ask for songs: search the library, or paste a YouTube link. */
export function AddSheet({ dict, onClose, onAdd }: { dict: Dict; onClose: () => void; onAdd: (cue: Cue) => void }) {
  const t = dict.add;
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found>({ q: "", songs: [] });
  const q = text.trim();

  useEffect(() => {
    if (!q) return;
    const stop = new AbortController();
    const link = youTubeId(q);
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(link ? `/api/video?id=${link}` : `/api/search?q=${encodeURIComponent(q)}`, { signal: stop.signal });
        const body = await r.json();
        const songs: Cue[] = r.ok ? (link ? [body.song] : body.songs) : [];
        setFound({ q, songs: applyFeedback(songs), bad: !!link && !r.ok });
      } catch {
        if (!stop.signal.aborted) setFound({ q, songs: [], bad: !!link });
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [q]);

  const songs = q ? found.songs : [];
  return (
    <Sheet title={t.title} close={dict.player.close} onClose={onClose} beside>
      <label className="block">
        <span className="mb-2 block text-mute">{t.label}</span>
        <input type="search" data-start autoComplete="off" enterKeyHint="search" className="field" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <ul className="rows mt-3">
        {songs.map((s) => (
          <li key={s.id}>
            <button type="button" className="row" aria-label={fmt(t.add, { title: s.title })} onClick={() => onAdd(s)}>
              <span className="row-text">
                <b>{s.title}</b>
                <span>{s.artist}</span>
              </span>
              <Icon name="plus" className="text-xl text-a-deep" />
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className="mt-3 text-mute">
        {q && found.q === q && !songs.length ? (found.bad ? t.badLink : t.none) : t.hint}
      </p>
    </Sheet>
  );
}
