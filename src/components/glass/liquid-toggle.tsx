"use client";

import { useEffect, useRef } from "react";
import { GLASS } from "@/lib/glass/lens";
import { makeDrop } from "./drag";
import { useGlass } from "./use-glass";

/** Backdrop's switch. */
export function LiquidToggle({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  const thumb = useRef<HTMLSpanElement>(null);
  const drop = useRef<ReturnType<typeof makeDrop> | null>(null);
  const first = useRef(on);
  useGlass(thumb, GLASS.thumb);
  useEffect(() => {
    const d = makeDrop(thumb.current!, { value: first.current ? 1 : 0, pressedScale: 1.5, place: (v) => `translateX(${v * 20}px)` });
    drop.current = d;
    return () => {
      d.stop();
      drop.current = null;
    };
  }, []);
  useEffect(() => drop.current?.go(on ? 1 : 0), [on]);
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="toggle">
      <span ref={thumb} className="toggle-thumb" />
    </button>
  );
}
