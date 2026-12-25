import { genreCounts, SONGS } from "@/lib/catalog";

// GET /api/catalog -> song counts per language and genre
export async function GET() {
  return Response.json({
    total: SONGS.length,
    byLang: { de: SONGS.filter((s) => s.lang === "de").length, en: SONGS.filter((s) => s.lang === "en").length },
    genres: genreCounts(),
  });
}
