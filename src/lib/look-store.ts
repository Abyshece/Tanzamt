import type { LookName } from "./looks";

// The wallpaper sits in the layout, the occasion is chosen inside a page.
let look: LookName = "day";
const listeners = new Set<() => void>();

export const lookStore = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  get: () => look,
  server: (): LookName => "day",
  set(next: LookName) {
    if (next === look) return;
    look = next;
    for (const fn of listeners) fn();
  },
};
