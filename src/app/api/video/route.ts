import type { NextRequest } from "next/server";
import type { Cue } from "@/lib/set-builder";

// GET /api/video?id=<YouTube ID> -> a song for a video that isn't in our library.
// The title comes from YouTube's public oEmbed address, which also fails for videos that
// can't be played on other websites. Asking from here keeps the visitor's IP address away from Google.
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!/^[\w-]{11}$/.test(id)) return Response.json({ error: "invalid_id" }, { status: 400 });
  const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, {
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!r?.ok) return Response.json({ error: "not_playable" }, { status: 404 });
  const video = (await r.json()) as { title?: string; author_name?: string };
  // "Artist - Title (Official Video)" is by far the most common form
  const [left, ...rest] = String(video.title ?? "").replace(/\s*[([][^)\]]*(official|offizielle|video|audio|lyric|remaster|HD|4K)[^)\]]*[)\]]/gi, "").split(/\s+[-–—]\s+/);
  const title = rest.join(" - ") || left;
  const artist = rest.length ? left : String(video.author_name ?? "").replace(/ - Topic$|VEVO$/i, "");
  const song: Cue = {
    id: `yt-${id}`, title: title.slice(0, 120), artist: artist.slice(0, 120), lang: "en", genre: "", year: 0, energy: 0,
    youtube: [id], entry: 45, end: 105, sure: false, len: null, cuts: [],
  };
  return Response.json({ song });
}
