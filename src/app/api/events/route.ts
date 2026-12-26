// POST /api/events  { events: [{ t, type, songId?, at?, value? }] }
//
// Listening feedback (skips, "play full", changed cuts, wishes). This prototype has no
// database yet: events are validated and counted, then dropped. Connect Postgres
// (e.g. Neon through the Vercel Marketplace) and insert them here to share what the
// crowd skips across all users.
const TYPES = new Set(["play", "skip", "full", "tune", "wish", "remove", "vibe", "error", "set_built", "set_end"]);

export async function POST(request: Request) {
  let body: { events?: unknown };
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const events = Array.isArray(body?.events) ? body.events.slice(0, 100) : [];
  const valid = events.filter(
    (e): e is { type: string } => !!e && typeof e === "object" && TYPES.has((e as { type?: string }).type ?? ""),
  );
  if (process.env.NODE_ENV !== "production") {
    const counts: Record<string, number> = {};
    for (const e of valid) counts[e.type] = (counts[e.type] ?? 0) + 1;
    console.info("[events]", JSON.stringify(counts));
  }
  return Response.json({ accepted: valid.length, stored: false }, { status: 202 });
}
