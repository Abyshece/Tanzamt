import type { Cue } from "@/lib/set-builder";
import { fmtTime } from "@/lib/genres";

/** Three real songs from the library, drawn as the parts that get played, handed from deck to deck. */
export function HeroMix({ cues }: { cues: Cue[] }) {
  const FADE = 4; // drawn wider than the real 1.5 s so the overlap is visible
  const blocks: { cue: Cue; from: number; width: number }[] = [];
  let at = 0;
  for (const cue of cues) {
    const width = (cue.end ?? cue.entry + 60) - cue.entry;
    blocks.push({ cue, from: at, width });
    at += width - FADE;
  }
  const total = at + FADE;
  return (
    <ul className="mt-10 grid gap-3">
      {blocks.map(({ cue, from, width }, i) => (
        <li key={cue.id} className="relative">
          <div className="relative h-3 rounded-full bg-panel">
            <span
              className="absolute inset-y-0 rounded-full"
              style={{
                left: `${(from / total) * 100}%`,
                width: `${(width / total) * 100}%`,
                background: i % 2 ? "var(--color-b)" : "var(--color-a)",
              }}
            />
          </div>
          <p className="mt-1.5 text-sm">
            <span className="font-semibold">{cue.title}</span>{" "}
            <span className="text-mute">
              {cue.artist}, {fmtTime(cue.entry)}–{fmtTime(cue.end ?? cue.entry + 60)}
            </span>
          </p>
        </li>
      ))}
    </ul>
  );
}
