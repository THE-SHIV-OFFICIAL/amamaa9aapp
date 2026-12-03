import { NextResponse } from "next/server";
import { loadCatalog } from "@/lib/indexedCatalog";
import { MovieApiError } from "@/lib/movieApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Hero banner + "Latest / Trending / Top rated" rows. Never includes 18+ files. */
export async function GET() {
  try {
    const safe = (await loadCatalog({})).filter((m) => !m.adult);
    const latest = safe.slice(0, 20);
    const byRating = [...safe].filter((m) => m.rating).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    const topRated = byRating.slice(0, 20);
    const trending = (byRating.length >= 9 ? byRating : safe).slice(0, 12);
    return NextResponse.json({ latest, trending, topRated });
  } catch (error) {
    const status = error instanceof MovieApiError ? error.statusCode : 502;
    return NextResponse.json({ latest: [], trending: [], topRated: [] }, { status });
  }
}
