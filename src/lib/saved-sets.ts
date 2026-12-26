// Sets saved under a name. They live in this browser; there are no accounts.

import type { Answers, Cue } from "./set-builder";

export type SavedSet = { id: string; name: string; at: number; answers: Answers; cues: Cue[] };

const KEY = "pawrty.sets";
const MAX = 30;
const EMPTY: SavedSet[] = [];
const listeners = new Set<() => void>();
let cache: SavedSet[] | null = null;

function load(): SavedSet[] {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(x) ? x : EMPTY;
  } catch {
    return EMPTY;
  }
}

function store(sets: SavedSet[]) {
  localStorage.setItem(KEY, JSON.stringify(sets)); // throws when storage is full or blocked
  cache = sets;
  for (const fn of listeners) fn();
}

export const savedSets = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  get: () => (cache ??= load()),
  server: () => EMPTY,
  /** Returns false if the browser wouldn't store it. */
  save(set: Omit<SavedSet, "id" | "at">) {
    try {
      const entry = { ...set, id: crypto.randomUUID(), at: Date.now() };
      store([entry, ...savedSets.get()].slice(0, MAX));
      return true;
    } catch {
      return false;
    }
  },
  remove(id: string) {
    store(savedSets.get().filter((s) => s.id !== id));
  },
  /** Undo of remove(). */
  restore(set: SavedSet) {
    store([...savedSets.get(), set].sort((a, b) => b.at - a.at));
  },
};
