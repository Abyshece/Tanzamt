import type { NextRequest } from "next/server";
import { searchSongs } from "@/lib/set-builder";

// GET /api/search?q=nena -> { songs }
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q") ?? "";
  return Response.json({ songs: searchSongs(q.slice(0, 100)) });
}
