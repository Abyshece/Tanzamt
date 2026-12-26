"use client";

import { useEffect, useRef, type ButtonHTMLAttributes } from "react";
import { GLASS } from "@/lib/glass/lens";
import { animator, Spring } from "@/lib/glass/spring";
import { useGlass } from "./use-glass";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /**
   * clear: glass only. surface: glass with a light film. tint: coral, for the one main action.
   * flat: for buttons that already sit on a pane of glass, like the ones in Backdrop's dialog.
   */
  look?: "clear" | "surface" | "tint" | "flat" | "flat-tint";
  round?: boolean;
};

/**
 * The button from Backdrop's catalog app: it swells a little when pressed, leans after the
 * finger, stretches in that direction and glows where it is touched.
 */
export function LiquidButton({ look = "surface", round, className = "", children, ...rest }: Props) {
  const ref = useRef<HTMLButtonElement>(null);
  useGlass(ref, look.startsWith("flat") ? null : GLASS.button);

  useEffect(() => {
    const el = ref.current!;
    const press = new Spring(0, 0.5, 300);
    const x = new Spring(0, 0.5, 300, 0.1);
    const y = new Spring(0, 0.5, 300, 0.1);
    const draw = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const small = Math.min(w, h);
      const big = Math.max(w, h);
      const grow = 1 + (4 / h) * press.value;
      const lean = (v: number) => small * Math.tanh((0.05 * v) / small);
      const angle = Math.atan2(y.value, x.value);
      const sx = grow + (4 / h) * Math.abs((Math.cos(angle) * x.value) / big) * Math.min(w / h, 1);
      const sy = grow + (4 / h) * Math.abs((Math.sin(angle) * y.value) / big) * Math.min(h / w, 1);
      const still = !press.value && !x.value && !y.value;
      el.style.transform = still ? "" : `translate(${lean(x.value)}px, ${lean(y.value)}px) scale(${sx}, ${sy})`;
      el.style.setProperty("--press", String(Math.max(0, press.value)));
    };
    const anim = animator([press, x, y], draw);
    let from: { x: number; y: number } | null = null;

    const glow = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--gx", `${e.clientX - r.left}px`);
      el.style.setProperty("--gy", `${e.clientY - r.top}px`);
    };
    const down = (e: PointerEvent) => {
      if (el.disabled || e.button) return;
      from = { x: e.clientX, y: e.clientY };
      glow(e);
      press.target = 1;
      anim.run();
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    };
    const move = (e: PointerEvent) => {
      if (!from) return;
      glow(e);
      x.snap(e.clientX - from.x);
      y.snap(e.clientY - from.y);
      anim.run();
    };
    const up = () => {
      from = null;
      press.target = x.target = y.target = 0;
      anim.run();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointerdown", down);
    return () => {
      el.removeEventListener("pointerdown", down);
      up();
      anim.stop();
    };
  }, []);

  return (
    <button ref={ref} type="button" {...rest} data-look={look} data-round={round} className={`liquid ${className}`}>
      {children}
    </button>
  );
}
