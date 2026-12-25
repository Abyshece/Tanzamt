/** Draws a whole song as a line and fills the part PAWRTY plays. */
export function Strip({
  entry,
  end,
  len,
  deck,
  position,
  big,
}: {
  entry: number;
  end: number | null;
  len: number | null;
  deck: "A" | "B";
  position?: number;
  big?: boolean;
}) {
  const total = Math.max(len ?? 210, end ?? 0, entry + 30);
  const stop = Math.min(end ?? total, total);
  const pct = (s: number) => `${(Math.max(0, Math.min(s, total)) / total) * 100}%`;
  const color = deck === "A" ? "var(--color-a)" : "var(--color-b)";
  const playing = position !== undefined;
  return (
    <div className="strip" data-big={big} aria-hidden="true">
      <i style={{ left: pct(entry), width: `calc(${pct(stop)} - ${pct(entry)})`, background: color, opacity: playing ? 0.35 : 0.9 }} />
      {playing && position > entry && (
        <i style={{ left: pct(entry), width: `calc(${pct(Math.min(position, stop))} - ${pct(entry)})`, background: color }} />
      )}
    </div>
  );
}
