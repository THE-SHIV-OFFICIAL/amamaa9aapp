import { isSeriesTitle, loadCatalog, type IndexedMovie } from "@/lib/indexedCatalog";
import type { Movie } from "@/lib/tmdb";

export interface VerifiedItem extends Movie {
  apiId: string;
  apiIds: string[];
  quality: string | null;
  language: string | null;
  yearNum: number | null;
  genre_ids: number[];
  original_language?: string;
  origin_country_list: string[];
  isNew2026: boolean;
  isBollywood: boolean;
  isHollywood: boolean;
  isSouth: boolean;
  isKDrama: boolean;
  isCartoonAnime: boolean;
  isWebSeries: boolean;
  releaseDate: string | null;
}

interface TmdbVerifyMeta {
  tmdbId: number;
  mediaType: "movie" | "tv";
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  voteAverage: number;
  popularity: number;
  releaseDate: string | null;
  genreIds: number[];
  originalLanguage: string;
  originCountry: string[];
}

const tmdbVerifyCache = new Map<string, { at: number; meta: TmdbVerifyMeta | null }>();
const TMDB_TTL_MS = 24 * 60 * 60 * 1000;

let verifiedCache: { at: number; items: VerifiedItem[] } | null = null;
let verifiedInflight: Promise<VerifiedItem[]> | null = null;
const CATALOG_TTL_MS = 90 * 1000;

function cleanTitleForTmdb(raw: string): { title: string; year: string | null } {
  const year = raw.match(/\b(19|20)\d{2}\b/)?.[0] ?? null;
  const title = raw
    .replace(/[\[\(].*?[\]\)]/g, " ")
    .replace(/\bS\d{1,2}[\s._-]*E\d{1,3}\b.*$/i, " ")
    .replace(/\bSeason\s*\d+\b.*$/i, " ")
    .replace(/\b(2160|1080|720|480|360)p\b.*$/i, " ")
    .replace(
      /\b(4k|hevc|x264|x265|h\.?264|h\.?265|hdrip|webrip|web-?dl|bluray|brrip|dvdrip|hdtc|camrip|dual audio|multi audio|hindi|english|tamil|telugu|malayalam|bengali|kannada|punjabi|korean|japanese|dubbed|esub|esubs)\b.*$/i,
      " ",
    )
    .replace(/\b(19|20)\d{2}\b.*$/, " ")
    .replace(/[._]+/g, " ")
    .replace(/[-–—]+$/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { title: title || raw.trim(), year };
}

function groupKey(title: string): string {
  return cleanTitleForTmdb(title)
    .title.toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

async function verifyWithTmdb(rawTitle: string, hintYear: number | null, preferTv: boolean): Promise<TmdbVerifyMeta | null> {
  const { title, year } = cleanTitleForTmdb(rawTitle);
  const y = hintYear ? String(hintYear) : year;
  const cacheKey = `${title.toLowerCase()}|${y ?? ""}|${preferTv ? "tv" : "mv"}`;
  const hit = tmdbVerifyCache.get(cacheKey);
  if (hit && Date.now() - hit.at < TMDB_TTL_MS) return hit.meta;

  const apiKey = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY;
  if (!apiKey || apiKey === "your_tmdb_api_key_here") {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url = new URL("https://api.themoviedb.org/3/search/multi");
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("query", title);
    url.searchParams.set("include_adult", "false");

    const res = await fetch(url.toString(), {
      next: { revalidate: 86400 },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    const results = (data?.results ?? []).filter(
      (r: any) => !r.adult && (r.media_type === "movie" || r.media_type === "tv"),
    );
    if (!results.length) {
      tmdbVerifyCache.set(cacheKey, { at: Date.now(), meta: null });
      return null;
    }

    const best =
      (y &&
        results.find(
          (r: any) =>
            (r.release_date || r.first_air_date || "").startsWith(y) &&
            (!preferTv || r.media_type === "tv"),
        )) ||
      (preferTv && results.find((r: any) => r.media_type === "tv")) ||
      (y && results.find((r: any) => (r.release_date || r.first_air_date || "").startsWith(y))) ||
      results[0];

    const meta: TmdbVerifyMeta = {
      tmdbId: Number(best.id),
      mediaType: best.media_type === "tv" ? "tv" : "movie",
      title: best.title || best.name || title,
      overview: best.overview || "",
      posterPath: best.poster_path || null,
      backdropPath: best.backdrop_path || null,
      voteAverage: typeof best.vote_average === "number" ? best.vote_average : 0,
      popularity: typeof best.popularity === "number" ? best.popularity : 0,
      releaseDate: best.release_date || best.first_air_date || null,
      genreIds: Array.isArray(best.genre_ids) ? best.genre_ids.map(Number) : [],
      originalLanguage: String(best.original_language || "").toLowerCase(),
      originCountry: Array.isArray(best.origin_country)
        ? best.origin_country.map((c: string) => c.toUpperCase())
        : [],
    };
    tmdbVerifyCache.set(cacheKey, { at: Date.now(), meta });
    return meta;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

function classifyItem(primary: IndexedMovie, meta: TmdbVerifyMeta, isTV: boolean): VerifiedItem {
  const hay = `${primary.title} ${primary.caption ?? ""} ${primary.genre.join(" ")} ${primary.language ?? ""}`.toLowerCase();
  const lang = meta.originalLanguage;
  const countries = meta.originCountry;
  const genres = meta.genreIds;
  const releaseDate = meta.releaseDate;
  const yearNum = releaseDate ? Number(releaseDate.slice(0, 4)) || primary.year : primary.year;

  const isKDrama =
    countries.includes("KR") ||
    lang === "ko" ||
    /\b(k-?drama|korean|kdrama)\b/i.test(hay);

  const isCartoonAnime =
    genres.includes(16) ||
    genres.includes(10762) ||
    (lang === "ja" && (genres.includes(16) || /\b(anime|cartoon|chhota|doraemon|shinchan|naruto|one piece|ben 10)\b/i.test(hay))) ||
    /\b(anime|cartoon|animated|animation|pixar|disney|dreamworks)\b/i.test(hay);

  const isSouth = ["ta", "te", "ml", "kn"].includes(lang);
  const isBollywood =
    !isKDrama &&
    !isCartoonAnime &&
    !isSouth &&
    (lang === "hi" || countries.includes("IN"));

  const isHollywood =
    !isKDrama &&
    !isCartoonAnime &&
    !isBollywood &&
    !isSouth &&
    (lang === "en" || countries.includes("US") || countries.includes("GB"));

  const isWebSeries = meta.mediaType === "tv" || isTV;
  const isNew2026 = Boolean(
    (yearNum && yearNum >= 2026) ||
      (releaseDate && (releaseDate.startsWith("2026") || releaseDate.startsWith("2025-12"))),
  );

  return {
    id: meta.tmdbId,
    title: meta.title,
    name: meta.title,
    overview: meta.overview || primary.overview || "",
    poster_path: meta.posterPath ?? undefined,
    backdrop_path: meta.backdropPath ?? undefined,
    release_date: meta.mediaType === "movie" ? (releaseDate ?? undefined) : undefined,
    first_air_date: meta.mediaType === "tv" ? (releaseDate ?? undefined) : undefined,
    vote_average: meta.voteAverage || primary.rating || 0,
    popularity: meta.popularity,
    media_type: meta.mediaType,
    origin_country: countries[0],
    adult: false,
    apiId: primary.id,
    apiIds: [primary.id],
    quality: primary.quality,
    language: primary.language,
    yearNum,
    genre_ids: genres,
    original_language: lang,
    origin_country_list: countries,
    isNew2026,
    isBollywood,
    isHollywood,
    isSouth,
    isKDrama,
    isCartoonAnime,
    isWebSeries,
    releaseDate,
  };
}

async function buildVerifiedCatalog(): Promise<VerifiedItem[]> {
  const raw = await loadCatalog({});
  const safe = raw.filter((m) => !m.adult && m.title && m.title !== "Untitled");

  const grouped = new Map<string, { primary: IndexedMovie; ids: string[]; isTV: boolean }>();
  for (const m of safe) {
    const key = groupKey(m.title);
    if (!key) continue;
    const isTV = isSeriesTitle(m.title);
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, { primary: m, ids: [m.id], isTV });
    } else {
      existing.ids.push(m.id);
      if (isTV) existing.isTV = true;
      if (!existing.primary.poster && m.poster) existing.primary = m;
    }
  }

  // Verify top 160 unique titles from the API against TMDB (newest first)
  const candidates = Array.from(grouped.values()).slice(0, 160);
  const verified = await mapWithConcurrency(candidates, 10, async (entry) => {
    const meta = await verifyWithTmdb(entry.primary.title, entry.primary.year, entry.isTV);
    if (!meta) return null;
    // Skip items without any TMDB image so the UI stays clean & professional
    if (!meta.posterPath && !meta.backdropPath) return null;
    const item = classifyItem(entry.primary, meta, entry.isTV);
    item.apiIds = entry.ids;
    return item;
  });

  // Deduplicate by TMDB id + media_type
  const seenTmdb = new Set<string>();
  const out: VerifiedItem[] = [];
  for (const item of verified) {
    if (!item) continue;
    const k = `${item.media_type}:${item.id}`;
    if (seenTmdb.has(k)) continue;
    seenTmdb.add(k);
    out.push(item);
  }
  return out;
}

export async function getVerifiedCatalog(): Promise<VerifiedItem[]> {
  if (verifiedCache && Date.now() - verifiedCache.at < CATALOG_TTL_MS) {
    return verifiedCache.items;
  }

  if (!verifiedInflight) {
    verifiedInflight = buildVerifiedCatalog()
      .then((items) => {
        verifiedCache = { at: Date.now(), items };
        return items;
      })
      .finally(() => {
        verifiedInflight = null;
      });
  }

  try {
    return await verifiedInflight;
  } catch (error) {
    if (verifiedCache) return verifiedCache.items;
    throw error;
  }
}

export async function getHomeSections() {
  const items = await getVerifiedCatalog();

  const highlights2026 = items
    .filter((i) => i.isNew2026)
    .concat(items.filter((i) => !i.isNew2026))
    .slice(0, 16);

  const heroPool = items.filter((i) => i.backdrop_path);
  const hero = [
    ...heroPool.filter((i) => i.isNew2026),
    ...heroPool.filter((i) => !i.isNew2026).sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0)),
  ]
    .filter((v, idx, arr) => arr.findIndex((x) => x.id === v.id && x.media_type === v.media_type) === idx)
    .slice(0, 8);

  const bollywood = items.filter((i) => i.isBollywood && !i.isWebSeries).slice(0, 24);
  const hollywood = items.filter((i) => i.isHollywood && !i.isWebSeries).slice(0, 24);
  const south = items.filter((i) => i.isSouth).slice(0, 24);
  const webseries = items.filter((i) => i.isWebSeries && !i.isKDrama && !i.isCartoonAnime).slice(0, 24);
  const kdrama = items.filter((i) => i.isKDrama).slice(0, 24);
  const cartoonAnime = items.filter((i) => i.isCartoonAnime).slice(0, 24);
  const latestAll = items.slice(0, 24);
  const topRated = [...items].sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0)).slice(0, 24);

  return {
    hero,
    highlights2026,
    latestAll,
    bollywood,
    hollywood,
    south,
    webseries,
    kdrama,
    cartoonAnime,
    topRated,
    totalVerified: items.length,
  };
}
