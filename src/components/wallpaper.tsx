"use client";

import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { setWallpaper } from "@/lib/glass/lens";
import { lookStore } from "@/lib/look-store";
import { LOOKS } from "@/lib/looks";

export function Wallpaper() {
  const look = useSyncExternalStore(lookStore.subscribe, lookStore.get, lookStore.server);
  const uid = useId();
  const ref = useRef<SVGSVGElement>(null);
  const c = LOOKS[look];
  useEffect(() => {
    const paint = () => ref.current && setWallpaper(ref.current);
    paint();
    window.addEventListener("resize", paint);
    return () => window.removeEventListener("resize", paint);
  }, [look]);

  // plain attributes, no CSS: Safari and Firefox get this drawing as a picture, see lens.ts
  const ramp = (id: string, from: string, to: string, flip = false) => (
    <linearGradient id={uid + id} x1={flip ? "1" : "0"} y1={flip ? "1" : "0"} x2={flip ? "0" : "1"} y2={flip ? "0" : "1"}>
      <stop offset="0" stopColor={from} />
      <stop offset="1" stopColor={to} />
    </linearGradient>
  );
  return (
    <svg ref={ref} className="wallpaper" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>
        {ramp("sky", c.sky, "#f4faff")}
        {ramp("sun", c.sun, "#fff8f4", true)}
        {ramp("hill", c.hill, "#eef7ff")}
      </defs>
      <rect width="100%" height="100%" fill="#fbfcff" />
      <circle cx="8%" cy="2%" r="40%" fill={`url(#${uid}sky)`} />
      <circle cx="96%" cy="88%" r="42%" fill={`url(#${uid}sun)`} />
      <circle cx="84%" cy="20%" r="13%" fill="none" stroke={c.ring} strokeWidth="4.5%" strokeOpacity="0.75" />
      <circle cx="21%" cy="69%" r="8%" fill={`url(#${uid}sun)`} />
      <ellipse cx="44%" cy="106%" rx="62%" ry="43%" fill={`url(#${uid}hill)`} />
    </svg>
  );
}
