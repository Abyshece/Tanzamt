import type { Cue } from "./set-builder";

/** Shortest part of a song worth playing, in seconds. */
export const MIN_WINDOW = 30;
const SAME_EDIT_SEC = 3;
/** Hand-tuned cuts may be shorter than the ones we choose. */
export const MIN_TUNED = 15;

/** Moves where a song comes in and goes out, for every known version of it. */
export function shiftWindow<T extends Cue>(cue: T, by: { entry?: number; end?: number }): T {
  const shift = <W extends { entry: number; end: number | null; len: number | null }>(w: W): W => {
    const entry = Math.max(0, w.entry + (by.entry ?? 0));
    const from = w.end ?? (by.end && by.end < 0 ? w.len : null); // null = plays to the end
    const end = from === null ? null : Math.max(entry + MIN_TUNED, from + (by.end ?? 0));
    return { ...w, entry, end: end !== null && w.len && end >= w.len - 2 ? null : end };
  };
  return { ...shift(cue), cuts: cue.cuts.map(shift) };
}

/** Once the real video length is known, switches to the window timed for that version. */
export function fitToVideo(cue: Cue, videoSec: number): Cue {
  if (videoSec <= 0) return cue;
  const best = cue.cuts.reduce<Cue["cuts"][number] | null>(
    (b, c) => (!b || Math.abs(c.len - videoSec) < Math.abs(b.len - videoSec) ? c : b),
    null,
  );
  if (best && Math.abs(best.len - videoSec) <= SAME_EDIT_SEC)
    return { ...cue, entry: best.entry, end: best.end, len: videoSec, sure: !best.late };
  // no lyrics for this version: keep the estimate, but make sure it lies inside the video
  const entry = cue.entry < videoSec - MIN_WINDOW ? cue.entry : Math.round(videoSec * 0.25);
  const end = cue.end !== null && cue.end > entry && cue.end < videoSec - 2 ? cue.end : null;
  return { ...cue, entry, end: end ?? Math.min(entry + 60, videoSec), len: videoSec, sure: false };
}
