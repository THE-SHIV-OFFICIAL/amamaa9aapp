import { NextResponse } from "next/server";
import { isSeriesTitle, loadCatalog, type IndexedMovie } from "@/lib/indexedCatalog";
import { MovieApiError } from "@/lib/movieApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function groupKey(title: string): string {
  return title
    .replace(/[\[\(][^\]\)]*[\]\)]/g, " ")
    .replace(/\bS\d{1,2}[\s._-]*E\d{1,3}\b.*$/i, " ")
    .replace(/\b(2160|1080|720|480|360)p\b/gi, " ")
    .replace(/\b(4k|hevc|x264|x265|hdrip|webrip|web-?dl|bluray|brrip|dvdrip|hindi|english|tamil|telugu|malayalam|bengali)\b/gi, " ")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

type Sort = "latest" | "rating" | "title" | "year";

function sortGroups(groups: IndexedMovie[][], sort: Sort): IndexedMovie[][] {
  const best = (g: IndexedMovie[]) => g[0];
  switch (sort) {
    case "rating":
      return [...groups].sort((a, b) => (best(b).rating ?? 0) - (best(a).rating ?? 0));
    case "year":
      return [...groups].sort((a, b) => (best(b).year ?? 0) - (best(a).year ?? 0));
    case "title":
      return [...groups].sort((a, b) => best(a).title.localeCompare(best(b).title));
    default:
      return groups; // upstream order = latest added first
  }
}

/**
 * Real catalogue from the Railway movie API (only files that actually exist there).
 *  ?adult=true            -> ONLY 18+ files        (used by /18-plus)
 *  default                -> everything EXCEPT 18+ files
 *  ?type=movie|series|all -> filter movies / web series
 *  ?sort=latest|rating|title|year
 *  ?year=2024
 */
export async function GET(request: Request) {
  const p = new URL(request.url).searchParams;
  const limit = Math.min(Math.max(Number(p.get("limit")) || 50, 1), 200);
  const page = Math.max(Number(p.get("page")) || 1, 1);
  const wantsAdult = p.get("adult") === "true";
  const type = p.get("type") === "movie" || p.get("type") === "series" ? p.get("type") : "all";
  const sortParam = p.get("sort");
  const sort: Sort = sortParam === "rating" || sortParam === "title" || sortParam === "year" ? sortParam : "latest";
  const year = Number(p.get("year")) || null;

  try {
    const all = await loadCatalog({
      q: p.get("q") ?? undefined,
      quality: p.get("quality") ?? undefined,
      language: p.get("language") ?? undefined,
    });

    // Keep files of the same title next to each other so quality versions / episodes land on one page.
    const byTitle = new Map<string, IndexedMovie[]>();
    for (const m of all) {
      if (m.adult !== wantsAdult) continue;
      if (year && m.year !== year) continue;
      const key = groupKey(m.title);
      const list = byTitle.get(key);
      if (list) list.push(m);
      else byTitle.set(key, [m]);
    }

    const allGroups = Array.from(byTitle.values());
    const counts = {
      all: allGroups.length,
      movie: allGroups.filter((g) => !isSeriesTitle(g[0].title)).length,
      series: allGroups.filter((g) => isSeriesTitle(g[0].title)).length,
    };
    const typed =
      type === "movie" ? allGroups.filter((g) => !isSeriesTitle(g[0].title))
      : type === "series" ? allGroups.filter((g) => isSeriesTitle(g[0].title))
      : allGroups;

    const filtered = sortGroups(typed, sort).flat();
    const start = (page - 1) * limit;
    return NextResponse.json(
      { items: filtered.slice(start, start + limit), total: filtered.length, page, counts },
      { headers: { "Cache-Control": "private, max-age=30" } },
    );
  } catch (error) {
    const status = error instanceof MovieApiError ? error.statusCode : 502;
    const message = error instanceof MovieApiError ? error.message : "Movie API is temporarily unavailable.";
    return NextResponse.json({ items: [], total: 0, counts: { all: 0, movie: 0, series: 0 }, error: message }, { status });
  }
}
