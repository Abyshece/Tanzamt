"use client";

import { useEffect, useRef } from "react";
import { GLASS } from "@/lib/glass/lens";
import { makeDrop } from "./drag";
import { useGlass } from "./use-glass";

/** Backdrop's slider: a white thumb that turns into glass while you hold it. */
export function LiquidSlider({ label, value, max, from, to, text, disabled, onSeek }: {
  label: string;
  value: number;
  max: number;
  /** the part that gets played, drawn stronger on the track */
  from: number;
  to: number;
  text: (v: number) => string;
  disabled?: boolean;
  onSeek: (v: number) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const drop = useRef<ReturnType<typeof makeDrop> | null>(null);
  const latest = useRef({ max, from, onSeek, disabled, text });
  useGlass(thumb, GLASS.thumb);

  useEffect(() => {
    latest.current = { max, from, onSeek, disabled, text };
    drop.current?.set(max ? Math.min(1, value / max) : 0);
  });

  useEffect(() => {
    const el = root.current!;
    // the last frame can come after React has emptied the refs
    const bar = fill.current!;
    const bubble = tip.current!;
    drop.current = makeDrop(thumb.current!, {
      value: 0,
      pressedScale: 1.5,
      place: (v) => {
        const w = el.clientWidth;
        const x = Math.max(-10, Math.min(w - 30, w * v - 20));
        const start = latest.current.max ? latest.current.from / latest.current.max : 0;
        bar.style.left = `${Math.min(start, v) * 100}%`;
        bar.style.width = `${Math.max(0, v - start) * 100}%`;
        return `translateX(${x}px)`;
      },
    });
    const d = drop.current;
    const read = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    };
    const show = (v: number) => {
      bubble.textContent = latest.current.text(v * latest.current.max);
      bubble.style.left = `${v * 100}%`;
      bubble.dataset.on = "true";
    };
    let holding = false;
    const down = (e: PointerEvent) => {
      if (e.button || latest.current.disabled) return;
      holding = true;
      el.setPointerCapture(e.pointerId);
      d.hold(read(e));
      show(read(e));
    };
    const move = (e: PointerEvent) => {
      if (!holding) return;
      d.hold(read(e));
      show(read(e));
    };
    const up = (e: PointerEvent) => {
      if (!holding) return;
      holding = false;
      bubble.dataset.on = "false";
      if (e.type === "pointerup") latest.current.onSeek(d.target * latest.current.max);
      d.drop();
    };
    const resize = new ResizeObserver(() => d.redraw());
    resize.observe(el);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      resize.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      d.stop();
      drop.current = null;
    };
  }, []);

  const pct = (v: number) => (max ? `${Math.max(0, Math.min(100, (v / max) * 100))}%` : "0%");
  return (
    <div
      ref={root}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(value)}
      aria-valuetext={text(value)}
      aria-disabled={disabled}
      className="slider"
      onKeyDown={(e) => {
        const by = { ArrowRight: 5, ArrowLeft: -5, PageUp: 15, PageDown: -15 }[e.key];
        if (!by || disabled) return;
        e.preventDefault();
        e.stopPropagation();
        onSeek(Math.max(0, value + by));
      }}
    >
      <div className="slider-track">
        <i style={{ left: pct(from), width: `calc(${pct(to)} - ${pct(from)})` }} />
        <b ref={fill} />
      </div>
      <div ref={thumb} className="slider-thumb" />
      <div ref={tip} className="slider-tip" aria-hidden="true" />
    </div>
  );
}
