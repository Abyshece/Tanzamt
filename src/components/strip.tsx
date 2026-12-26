/** Draws a whole song as a line and fills the part PAWRTY plays. */
export function Strip({ entry, end, len }: { entry: number; end: number | null; len: number | null }) {
  const total = Math.max(len ?? 210, end ?? 0, entry + 30);
  const stop = Math.min(end ?? total, total);
  const pct = (s: number) => `${(Math.max(0, Math.min(s, total)) / total) * 100}%`;
  return (
    <div className="strip" aria-hidden="true">
      <i style={{ left: pct(entry), width: `calc(${pct(stop)} - ${pct(entry)})` }} />
    </div>
  );
}
