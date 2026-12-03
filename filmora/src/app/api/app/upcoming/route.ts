import { NextResponse } from "next/server";
import { getVerifiedCatalog } from "@/lib/verifiedCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TMDB_IMG = "https://image.tmdb.org/t/p";

export async function GET() {
  try {
    const verified = await getVerifiedCatalog();

    // Prioritize 2026 releases first, then newest added API titles
    const sorted = [
      ...verified.filter((i) => i.isNew2026),
      ...verified.filter((i) => !i.isNew2026),
    ].slice(0, 25);

    const movies = sorted.map((item) => ({
      id: item.id,
      apiId: item.apiId,
      mediaType: item.media_type,
      title: item.title || item.name || "New Release",
      year: item.yearNum,
      releaseDate: item.releaseDate ?? (item.yearNum ? String(item.yearNum) : null),
      quality: item.quality,
      language: item.language,
      isNew2026: item.isNew2026,
      rating: item.vote_average ? Number(item.vote_average.toFixed(1)) : null,
      overview: item.overview || "",
      poster: item.poster_path ? `${TMDB_IMG}/w342${item.poster_path}` : null,
      backdrop: item.backdrop_path ? `${TMDB_IMG}/w780${item.backdrop_path}` : null,
      watchUrl: `/watch/${item.media_type}/${item.id}`,
    }));

    return NextResponse.json(
      { movies, items: movies, checkedAt: new Date().toISOString() },
      { headers: { "Cache-Control": "public, max-age=120, stale-while-revalidate=300" } },
    );
  } catch {
    return NextResponse.json(
      { movies: [], items: [], checkedAt: new Date().toISOString() },
      { status: 200 },
    );
  }
}
