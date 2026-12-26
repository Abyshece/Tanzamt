"use client";

import { useRef, useState } from "react";
import type { Dict } from "@/i18n";
import { fmt } from "@/i18n/format";
import { fmtTime } from "@/lib/genres";
import type { QueueCue } from "@/lib/player-engine";
import { Icon } from "./icon";

/** The songs to come. Tap one for its options, drag the handle to change the order. */
export function UpNext({ dict, cues, onOpen, onMove }: {
  dict: Dict;
  cues: QueueCue[];
  onOpen: (cue: QueueCue) => void;
  /** null while nothing plays: the order can't change yet */
  onMove: ((uid: number, to: number) => void) | null;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<{ uid: number; from: number; to: number; dy: number; row: number } | null>(null);
  const startY = useRef(0);

  // the list may change under a drag, e.g. when the next song starts
  const dragging = drag && cues[drag.from]?.uid === drag.uid ? drag : null;

  return (
    <ul ref={list} className="rows upnext" data-dragging={!!dragging}>
      {cues.map((c, i) => {
        let shift = 0;
        if (dragging) {
          if (i === dragging.from) shift = dragging.dy;
          else if (i > dragging.from && i <= dragging.to) shift = -dragging.row;
          else if (i < dragging.from && i >= dragging.to) shift = dragging.row;
        }
        return (
          <li key={c.uid} data-held={dragging?.uid === c.uid} style={shift ? { transform: `translateY(${shift}px)` } : undefined}>
            <button type="button" className="row" aria-haspopup="dialog" onClick={() => onOpen(c)}>
              <span className="row-text">
                <b>{c.title}</b>
                <span>
                  {c.asked && <em>{dict.song.wish}</em>}
                  {c.artist}
                </span>
              </span>
              <span className="row-time">{c.end === null ? "" : fmtTime(c.end - c.entry)}</span>
            </button>
            {onMove && (
              <button
                type="button"
                className="handle"
                aria-label={fmt(dict.song.move, { title: c.title })}
                onKeyDown={(e) => {
                  const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
                  if (!step) return;
                  e.preventDefault();
                  if (cues[i + step]) onMove(c.uid, i + step);
                }}
                onPointerDown={(e) => {
                  if (e.button) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  startY.current = e.clientY;
                  setDrag({ uid: c.uid, from: i, to: i, dy: 0, row: e.currentTarget.closest("li")!.offsetHeight });
                }}
                onPointerMove={(e) => {
                  if (!dragging) return;
                  const dy = e.clientY - startY.current;
                  const to = Math.max(0, Math.min(cues.length - 1, dragging.from + Math.round(dy / dragging.row)));
                  setDrag({ ...dragging, dy, to });
                }}
                onPointerUp={() => {
                  if (dragging && dragging.to !== dragging.from) onMove(dragging.uid, dragging.to);
                  setDrag(null);
                }}
                onPointerCancel={() => setDrag(null)}
              >
                <Icon name="dots-six-vertical" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
