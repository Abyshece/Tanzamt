"use client";

import { useEffect, useRef } from "react";
import { GLASS } from "@/lib/glass/lens";
import { makeDrop } from "./drag";
import { useGlass } from "./use-glass";

/** Backdrop's bottom tabs: a drop of glass slides over the labels and bends them. It can be tapped or dragged. */
export function LiquidTabs<T extends string>({ label, options, value, onChange, flat, className = "" }: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  /** on a pane of glass already */
  flat?: boolean;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  const drop = useRef<ReturnType<typeof makeDrop> | null>(null);
  const dragged = useRef(false);
  useGlass(track, flat ? null : GLASS.bar);
  useGlass(pill, GLASS.thumb);

  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const latest = useRef({ options, onChange, index });
  useEffect(() => {
    latest.current = { options, onChange, index };
    drop.current?.go(index);
  });

  useEffect(() => {
    const el = root.current!;
    drop.current = makeDrop(pill.current!, {
      value: latest.current.index,
      pressedScale: 78 / 56,
      place: (v) => `translateX(${v * 100}%)`,
    });
    const d = drop.current;
    let start: { x: number; index: number; moved: boolean } | null = null;
    const width = () => (el.clientWidth - 8) / latest.current.options.length;
    const down = (e: PointerEvent) => {
      if (e.button) return;
      dragged.current = false;
      start = { x: e.clientX, index: d.target, moved: false };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    };
    const move = (e: PointerEvent) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      if (!start.moved && Math.abs(dx) < 6) return;
      start.moved = dragged.current = true;
      d.hold(Math.max(0, Math.min(latest.current.options.length - 1, start.index + dx / width())));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (start?.moved) {
        const i = Math.round(d.target);
        d.hold(i);
        d.drop();
        const { options, index, onChange } = latest.current;
        if (i !== index) onChange(options[i].value);
      }
      start = null;
    };
    el.addEventListener("pointerdown", down);
    return () => {
      el.removeEventListener("pointerdown", down);
      up();
      d.stop();
      drop.current = null;
    };
  }, []);

  return (
    <div ref={root} role="radiogroup" aria-label={label} className={`tabs ${className}`} data-flat={flat} style={{ "--n": options.length } as React.CSSProperties}>
      <div ref={track} className="tabs-track" />
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={i === index}
          tabIndex={i === index ? 0 : -1}
          // the click that follows a drag must not pick the tab under the finger
          onClick={() => !dragged.current && onChange(o.value)}
          onKeyDown={(e) => {
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
            if (!step) return;
            dragged.current = false;
            e.preventDefault();
            const next = (i + step + options.length) % options.length;
            onChange(options[next].value);
            (e.currentTarget.parentElement!.querySelectorAll("[role=radio]")[next] as HTMLElement).focus();
          }}
        >
          {o.label}
        </button>
      ))}
      <div ref={pill} className="tabs-pill" aria-hidden="true" />
    </div>
  );
}
