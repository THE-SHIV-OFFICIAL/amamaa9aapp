import { NextResponse } from "next/server";
import { fuzzyTitleMatch, matchesEpisode, norm, parseEpisodeSpan } from "@/lib/sourceMatch";
import { loadCatalog, type IndexedMovie } from "@/lib/indexedCatalog";
import { groupMovieSources, MovieApiError, searchMovieApi, type MovieApiRecord } from "@/lib/movieApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const pad = (n: number) => String(n).padStart(2, "0");

function recordText(r: MovieApiRecord): string {
  return `${r.name ?? ""} ${r.title ?? ""} ${r.file_name ?? ""}`;
}

function indexedToRecord(m: IndexedMovie): MovieApiRecord {
  return {
    id: m.id,
    name: m.title,
    title: m.title,
    year: m.year ?? undefined,
    quality: m.quality ?? undefined,
    languages: m.language ?? undefined,
    size: m.fileSize,
    file_name: m.title,
    caption: m.caption ?? undefined,
    poster: m.poster ?? undefined,
    backdrop: m.backdrop ?? undefined,
    rating: m.rating ?? undefined,
    genre: m.genre,
    overview: m.overview ?? undefined,
  };
}

export interface CombinedPack {
  season: number;
  from: number;
  to: number;
  label: string;
  apiId: string;
}

/* ---- TMDB alternative names (cached 24h) ---- */
const altCache = new Map<string, { at: number; names: string[] }>();

async function tmdbNames(type: string, id: string): Promise<string[]> {
  const key = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY;
  if (!key || !id) return [];
  const cacheKey = `${type}:${id}`;
  const hit = altCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 24 * 3600_000) return hit.names;

  const kind = type === "tv" ? "tv" : "movie";
  const names: string[] = [];
  const get = async (path: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(
        `https://api.themoviedb.org/3${path}${path.includes("?") ? "&" : "?"}api_key=${key}`,
        { signal: controller.signal, next: { revalidate: 86400 } },
      );
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
  const [details, alts] = await Promise.all([get(`/${kind}/${id}`), get(`/${kind}/${id}/alternative_titles`)]);
  for (const n of [details?.name, details?.original_name, details?.title, details?.original_title]) {
    if (n) names.push(String(n));
  }
  const list = (alts?.results ?? alts?.titles ?? []) as Array<{ title?: string; name?: string; iso_3166_1?: string }>;
  for (const a of list) {
    const t = a.title ?? a.name;
    if (t && /^[ -ɏ]+$/.test(t) && ["IN", "US", "GB", "KR", "JP", "CA", "AU", ""].includes(a.iso_3166_1 ?? "")) {
      names.push(t);
    }
  }
  const unique = Array.from(new Set(names.map((n) => n.trim()).filter(Boolean))).slice(0, 6);
  altCache.set(cacheKey, { at: Date.now(), names: unique });
  return unique;
}

/** Title spellings to try, most specific first. */
function titleCandidates(titles: string[]): string[] {
  const out: string[] = [];
  const push = (v: string) => {
    const t = v.replace(/\s+/g, " ").trim();
    if (t.length >= 2 && !out.some((o) => norm(o) === norm(t))) out.push(t);
  };
  for (const title of titles) {
    push(title);
    push(title.replace(/\([^)]*\)/g, " ").replace(/[:\-–—_.,'!?&]/g, " "));
    push(title.split(/[:\-–—]/)[0]);
  }
  for (const title of titles.slice(0, 2)) {
    const words = norm(title).split(" ");
    for (const n of [4, 3, 2]) if (words.length > n) push(words.slice(0, n).join(" "));
  }
  return out.slice(0, 10);
}

function analyzeShowLibrary(mine: MovieApiRecord[]) {
  const seen = new Set<string>();
  const available: Array<{ season: number; episode: number }> = [];
  const packMap = new Map<string, CombinedPack>();

  for (const r of mine) {
    const text = recordText(r);
    const span = parseEpisodeSpan(text);
    if (!span) continue;

    if (span.isCombined) {
      const pk = `${span.season}:${span.from}-${span.to}`;
      if (!packMap.has(pk) && r.id != null) {
        packMap.set(pk, {
          season: span.season,
          from: span.from,
          to: span.to,
          label: span.label,
          apiId: String(r.id),
        });
      }
    }

    const cappedTo = Math.min(span.to, span.from + 60);
    for (let e = span.from; e <= cappedTo; e++) {
      const k = `${span.season}-${e}`;
      if (!seen.has(k)) {
        seen.add(k);
        available.push({ season: span.season, episode: e });
      }
    }
  }

  return {
    available: available.sort((a, b) => a.season - b.season || a.episode - b.episode).slice(0, 120),
    combinedPacks: Array.from(packMap.values()).sort((a, b) => a.season - b.season || a.from - b.from),
  };
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const title = params.get("title")?.trim() ?? "";
  const year = params.get("year");
  const type = params.get("type") === "tv" ? "tv" : "movie";
  const tmdbId = params.get("tmdb")?.trim() ?? "";
  const apiId = params.get("apiId")?.trim() ?? "";
  const altTitles = params.getAll("alt").map((t) => t.trim()).filter(Boolean);
  const season = Number(params.get("season")) || 0;
  const episode = Number(params.get("episode")) || 0;
  const isEpisode = season > 0 && episode > 0;
  if (!title && !apiId) return NextResponse.json({ sources: [], error: "Title is required." }, { status: 400 });

  const yearOpt = isEpisode || type === "tv" ? null : year;
  const tag = isEpisode ? `S${pad(season)}E${pad(episode)}` : "";

  try {
    let catalog: IndexedMovie[] = [];
    try {
      catalog = await loadCatalog({});
    } catch {
      catalog = [];
    }

    const names = await tmdbNames(type, tmdbId);
    const candidates = titleCandidates([title, ...altTitles, ...names]);

    let records: MovieApiRecord[] = [];
    let allShowRecords: MovieApiRecord[] = [];

    if (catalog.length > 0) {
      const catalogRecords = catalog.map(indexedToRecord);

      // Collect all records belonging to this show/movie for combined pack & episode detection
      for (const c of candidates) {
        const matchedAll = catalogRecords.filter((r) => {
          if (tmdbId && r.tmdb_id != null && String(r.tmdb_id) === tmdbId) return true;
          return fuzzyTitleMatch(recordText(r), c);
        });
        if (matchedAll.length > 0) {
          allShowRecords = matchedAll;
          break;
        }
      }

      if (apiId) {
        const direct = catalogRecords.find((r) => String(r.id) === apiId);
        if (direct && (!isEpisode || matchesEpisode(recordText(direct), season, episode))) {
          records.push(direct);
        }
      }

      if (tmdbId) {
        const byTmdb = catalogRecords.filter((r) => {
          if (r.tmdb_id == null || String(r.tmdb_id) !== tmdbId) return false;
          return !isEpisode || matchesEpisode(recordText(r), season, episode);
        });
        for (const r of byTmdb) {
          if (!records.some((x) => String(x.id) === String(r.id))) records.push(r);
        }
      }

      if (records.length === 0 && allShowRecords.length > 0) {
        records = allShowRecords.filter((r) => !isEpisode || matchesEpisode(recordText(r), season, episode));
      }
    }

    // Fast parallel upstream fallback if not found in cached catalog
    let lastError: unknown = null;
    if (records.length === 0) {
      const searchTargets = candidates.slice(0, 4).map((c) => (isEpisode ? `${c} ${tag}` : c));
      const settled = await Promise.allSettled(
        searchTargets.map((q) => searchMovieApi(q, { year: yearOpt, tmdbId: tmdbId || null })),
      );
      for (let i = 0; i < settled.length; i++) {
        const res = settled[i];
        if (res.status === "fulfilled") {
          const c = candidates[i];
          const kept = res.value.filter((r) => {
            if (isEpisode && !matchesEpisode(recordText(r), season, episode)) return false;
            if (tmdbId && r.tmdb_id != null && String(r.tmdb_id) === tmdbId) return true;
            return fuzzyTitleMatch(recordText(r), c);
          });
          if (kept.length > 0) {
            records = kept;
            if (allShowRecords.length === 0) allShowRecords = res.value.filter((r) => fuzzyTitleMatch(recordText(r), c));
            break;
          }
        } else {
          lastError = res.reason;
        }
      }
    }

    if (records.length === 0 && lastError instanceof MovieApiError && lastError.statusCode !== 404) {
      throw lastError;
    }

    const { available, combinedPacks } = type === "tv" ? analyzeShowLibrary(allShowRecords) : { available: [], combinedPacks: [] };
    const inLibrary = records.length > 0 || allShowRecords.length > 0;

    const sources = groupMovieSources(records, yearOpt).map((source) => ({
      ...source,
      url: `/api/stream/${encodeURIComponent(source.id)}`,
      watchUrl: `/api/stream/${encodeURIComponent(source.id)}?watch=1`,
    }));

    return NextResponse.json(
      {
        sources,
        combinedPacks,
        ...(sources.length === 0 ? { available, inLibrary } : {}),
      },
      { headers: { "Cache-Control": "private, max-age=30" } },
    );
  } catch (error) {
    const status = error instanceof MovieApiError ? error.statusCode : 502;
    const message = error instanceof MovieApiError ? error.message : "Movie API is temporarily unavailable.";
    return NextResponse.json({ sources: [], combinedPacks: [], error: message }, { status });
  }
}
