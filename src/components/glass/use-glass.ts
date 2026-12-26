"use client";

import { useEffect, type RefObject } from "react";
import { bendsLivePage, lensFilter, paintRim, type Glass } from "@/lib/glass/lens";

/** Turns an element into a pane of glass. It keeps up with changes of size and shape. */
export function useGlass(ref: RefObject<HTMLElement | null>, glass: Glass | null) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !glass) return;
    const soft = `saturate(${glass.saturate ?? 1.5})${glass.brightness ? ` brightness(${glass.brightness})` : ""}${glass.blur ? ` blur(${glass.blur}px)` : ""}`;

    if (!bendsLivePage()) {
      el.style.setProperty("-webkit-backdrop-filter", soft);
      el.style.setProperty("backdrop-filter", soft);
      const rim = document.createElement("canvas");
      rim.className = "glass-rim";
      rim.setAttribute("aria-hidden", "true");
      // the rim is opaque, so the colour of the glass has to lie on top of it
      const film = document.createElement("i");
      film.className = "glass-film";
      el.prepend(rim, film);
      el.dataset.rim = "true";
      const painted = paintRim(el, rim, glass);
      const watch = new ResizeObserver(painted.later);
      watch.observe(el);
      return () => {
        watch.disconnect();
        painted.stop();
        rim.remove();
        film.remove();
        delete el.dataset.rim;
      };
    }

    let release = () => {};
    let size = "";
    const fit = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w || !h) return;
      const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
      const next = `${w}/${h}/${radius}`;
      if (next === size) return;
      size = next;
      const f = lensFilter(w, h, radius, glass.lens);
      el.style.setProperty("backdrop-filter", `${soft} ${f.css}`);
      release();
      release = f.release;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => {
      watch.disconnect();
      release();
      el.style.removeProperty("backdrop-filter");
    };
  }, [ref, glass]);
}
