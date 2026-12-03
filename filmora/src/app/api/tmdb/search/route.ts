import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function cleanTitle(raw: string): { title: string; year: string | null } {
  const year = raw.match(/\b(19|20)\d{2}\b/)?.[0] ?? null;
  const title = raw
    .replace(/[\[\(].*?[\]\)]/g, " ")
    .replace(/\bS\d{1,2}[\s._-]*E\d{1,3}\b.*$/i, " ")
    .replace(/\b(2160|1080|720|480|360)p\b.*$/i, " ")
    .replace(/\b(hdrip|webrip|web-dl|bluray|hevc|x264|x265|dual audio|hindi|english)\b.*$/i, " ")
    .replace(/\b(19|20)\d{2}\b.*$/, " ")
    .replace(/[._]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { title: title || raw, year };
}

/** Poster / backdrop lookup for titles that come from the movie API. Adult results are skipped. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ error: "q required" }, { status: 400 });

  const key = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY;
  if (!key) return NextResponse.json({ error: "TMDB key missing" }, { status: 503 });

  const { title, year } = cleanTitle(q);
  const url = new URL("https://api.themoviedb.org/3/search/multi");
  url.searchParams.set("api_key", key);
  url.searchParams.set("query", title);
  url.searchParams.set("include_adult", "false");

  try {
    const res = await fetch(url, { next: { revalidate: 86400 } });
    if (!res.ok) return NextResponse.json({ error: "TMDB error" }, { status: 502 });
    const data = await res.json();
    const results = (data.results ?? []).filter(
      (r: any) => !r.adult && (r.media_type === "movie" || r.media_type === "tv"),
    );
    const best =
      (year && results.find((r: any) => (r.release_date || r.first_air_date || "").startsWith(year))) || results[0];
    if (!best) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({
      id: best.id,
      type: best.media_type,
      poster_path: best.poster_path ?? null,
      backdrop_path: best.backdrop_path ?? null,
      overview: best.overview ?? null,
    });
  } catch {
    return NextResponse.json({ error: "TMDB unreachable" }, { status: 502 });
  }
}
