import { buildSet, parseAnswers, parseTaste, SET_SIZE } from "@/lib/set-builder";

// POST /api/set
//   { answers, exclude?, seed?, offset?, taste? } -> { cues, seed, offset, topUp, poolSize }
// "exclude" carries the songs already queued, so asking again with offset > 0 returns
// the next block of the same set (the energy curve continues where it stopped).
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!body || typeof body !== "object") return Response.json({ error: "invalid_json" }, { status: 400 });
  const answers = parseAnswers(body.answers);
  if (!answers) return Response.json({ error: "invalid_answers" }, { status: 400 });
  const exclude = Array.isArray(body.exclude)
    ? body.exclude.filter((x): x is string => typeof x === "string").slice(0, 2000)
    : [];
  const seed = Number.isInteger(body.seed) ? (body.seed as number) : undefined;
  const offset = Number.isInteger(body.offset) && (body.offset as number) >= 0 ? (body.offset as number) : 0;
  const result = buildSet(answers, { exclude, seed, offset, count: SET_SIZE, taste: parseTaste(body.taste) });
  return Response.json(result);
}
