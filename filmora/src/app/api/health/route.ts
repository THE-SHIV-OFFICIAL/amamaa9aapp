import { NextResponse } from "next/server";
import { listMovieApi, MovieApiError } from "@/lib/movieApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Quick self-check for deployment: GET /api/health */
export async function GET() {
  const env = {
    MOVIE_API_URL: Boolean(process.env.MOVIE_API_URL),
    MOVIE_API_KEY: Boolean(process.env.MOVIE_API_KEY),
    TMDB_API_KEY: Boolean(process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY),
  };
  try {
    const started = Date.now();
    const { items, total } = await listMovieApi({ limit: 1 });
    return NextResponse.json({ ok: true, env, movieApi: { reachable: true, sample: items.length, total, ms: Date.now() - started } });
  } catch (error) {
    const message = error instanceof MovieApiError ? error.message : "Unknown error";
    const status = error instanceof MovieApiError ? error.statusCode : 502;
    return NextResponse.json({ ok: false, env, movieApi: { reachable: false, error: message } }, { status: status === 503 ? 503 : 502 });
  }
}
