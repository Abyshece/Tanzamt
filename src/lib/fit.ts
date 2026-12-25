import type { Cue } from "./set-builder";

/** Shortest part of a song worth playing, in seconds. */
export const MIN_WINDOW = 30;
const SAME_EDIT_SEC = 3;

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
