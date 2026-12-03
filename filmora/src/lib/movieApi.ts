const DEFAULT_MOVIE_API_URL = "https://anjalimovie.up.railway.app";

export interface MovieApiRecord {
  id?: string | number;
  name?: string;
  title?: string;
  year?: string | number;
  quality?: string;
  languages?: string[] | string;
  size?: number | string | null;
  size_text?: string;
  file_name?: string;
  tmdb_id?: string | number;
  caption?: string;
  poster?: string;
  backdrop?: string;
  rating?: number | string;
  genre?: string[] | string;
  overview?: string;
  created_at?: string;
}

export interface MovieApiStreamInfo {
  success?: boolean;
  stream_url?: string;
  download_url?: string;
  watch_url?: string;
  file_name?: string;
  size?: number | string | null;
  size_text?: string;
}

export interface MovieSource {
  id: string;
  title: string;
  year: number | null;
  quality: string;
  language: string;
  label: string;
  size: number | null;
  sizeText: string | null;
  fileName: string | null;
  tmdbId: string | null;
  /** File name suggests an audio track most browsers cannot decode (AC3 / E-AC3 / DTS / TrueHD / Atmos). */
  audioRisk: boolean;
}

/** Browsers (Chrome/Edge/Firefox) usually play AAC/MP3/Opus only; DD+/DTS plays silently. */
export function hasAudioRisk(name: string | null | undefined): boolean {
  if (!name) return false;
  return /\b(ddp?\s?[257]\.[01]|dd\+|e-?ac-?3|ac-?3|dts(?:-?hd)?|truehd|atmos)\b/i.test(name);
}

export class MovieApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "MovieApiError";
  }
}

/** Railway API lives under /api/v1. We try that first and fall back to the bare host. */
function getApiBaseUrls(): string[] {
  const configured = process.env.MOVIE_API_URL?.trim() || DEFAULT_MOVIE_API_URL;
  const url = new URL(configured);
  let path = url.pathname.replace(/\/site\/?$/, "").replace(/\/+$/, "");
  url.search = "";
  url.hash = "";

  const withV1 = new URL(url.toString());
  withV1.pathname = (path.endsWith("/api/v1") ? path : `${path}/api/v1`).replace(/\/+/g, "/");

  const bare = new URL(url.toString());
  bare.pathname = path.replace(/\/api\/v1$/, "");

  const list = [withV1, bare].map((u) => u.toString().replace(/\/$/, ""));
  return Array.from(new Set(list));
}

function createApiUrl(base: string, path: string, params?: URLSearchParams): URL {
  const url = new URL(`${base}${path.startsWith("/") ? path : `/${path}`}`);
  if (params) {
    params.forEach((value, key) => url.searchParams.set(key, value));
  }
  return url;
}

export function getMovieApiHeaders(): Record<string, string> {
  const apiKey = process.env.MOVIE_API_KEY?.trim() ?? "";
  return { Accept: "application/json", "X-API-Key": apiKey };
}

async function getMovieApiJson<T>(path: string, params?: URLSearchParams): Promise<T> {
  const apiKey = process.env.MOVIE_API_KEY?.trim();
  if (!apiKey) {
    throw new MovieApiError("Movie API key is not configured on the server.", 503);
  }

  let lastError: MovieApiError = new MovieApiError("Movie API could not be reached.", 502);

  for (const base of getApiBaseUrls()) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch(createApiUrl(base, path, params), {
        headers: getMovieApiHeaders(),
        cache: "no-store",
        signal: controller.signal,
      });

      if (response.ok) return (await response.json()) as T;

      // Wrong path -> try the next base URL.
      if (response.status === 404 || response.status === 405) {
        lastError = new MovieApiError("Movie API endpoint not found.", 404);
        continue;
      }

      const message =
        response.status === 401
          ? "Movie API key was rejected."
          : response.status === 403
            ? "Movie API key is expired or disabled."
            : response.status === 429
              ? "Movie API daily request limit reached."
              : "Movie API is temporarily unavailable.";
      throw new MovieApiError(message, response.status);
    } catch (error) {
      if (error instanceof MovieApiError) throw error;
      lastError = new MovieApiError("Movie API could not be reached.", 502);
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError;
}

/** Resolve the first working absolute URL for a path (used by the download proxy). */
export function getMovieApiCandidateUrls(path: string): string[] {
  return getApiBaseUrls().map((base) => createApiUrl(base, path).toString());
}

function languageNames(value: MovieApiRecord["languages"]): string[] {
  const items = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[|,/]+/)
      : [];
  return Array.from(new Set(items.map((item) => item.trim()).filter(Boolean)));
}

function normalizeQuality(value: string | undefined): string {
  const raw = value?.trim() ?? "";
  const match = raw.match(/(2160|1080|720|480|360)p/i);
  return match ? `${match[1]}p` : raw || "HD";
}

function qualityRank(value: string): number {
  const match = value.match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function languageRank(value: string): number {
  const normalized = value.toLowerCase();
  if (normalized.includes("hindi")) return 0;
  if (normalized.includes("dual")) return 1;
  if (normalized.includes("english")) return 2;
  if (normalized === "original") return 3;
  return 4;
}

function numberOrNull(value: number | string | null | undefined): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function groupMovieSources(records: MovieApiRecord[], requestedYear?: string | number | null): MovieSource[] {
  const normalized = records
    .map((record) => {
      const id = record.id == null ? "" : String(record.id);
      if (!id) return null;
      const languages = languageNames(record.languages);
      const language = languages.length > 0 ? languages.join(" / ") : "Original";
      const quality = normalizeQuality(record.quality);
      const year = numberOrNull(record.year);
      return {
        id,
        title: record.name?.trim() || record.title?.trim() || "Untitled",
        year,
        quality,
        language,
        label: `${quality} · ${language}`,
        size: numberOrNull(record.size),
        sizeText: record.size_text?.trim() || null,
        fileName: record.file_name?.trim() || record.name?.trim() || record.title?.trim() || null,
        tmdbId: record.tmdb_id == null ? null : String(record.tmdb_id),
        audioRisk: hasAudioRisk(record.file_name ?? record.name ?? record.title),
      } satisfies MovieSource;
    })
    .filter((source): source is MovieSource => source !== null);

  const targetYear = numberOrNull(requestedYear);
  const matchingYear = targetYear ? normalized.filter((source) => source.year === targetYear) : [];
  const candidates = matchingYear.length > 0 ? matchingYear : normalized;
  const unique = new Map<string, MovieSource>();

  for (const source of candidates) {
    const key = `${source.quality.toLowerCase()}|${source.language.toLowerCase()}`;
    const existing = unique.get(key);
    // Same quality + language: keep the file that is most likely to have working sound in a browser.
    if (!existing || (existing.audioRisk && !source.audioRisk)) unique.set(key, source);
  }

  return Array.from(unique.values()).sort(
    (a, b) => languageRank(a.language) - languageRank(b.language) || qualityRank(b.quality) - qualityRank(a.quality),
  );
}

export async function searchMovieApi(
  title: string,
  options: { year?: string | number | null; quality?: string; language?: string; tmdbId?: string | number | null } = {},
): Promise<MovieApiRecord[]> {
  const { items } = await listMovieApi({ q: title, ...options, limit: 50 });
  return items;
}

/** Generic listing used by the catalogue routes (/api/movies, /api/movies/featured). */
export async function listMovieApi(
  options: {
    q?: string;
    year?: string | number | null;
    quality?: string;
    language?: string;
    tmdbId?: string | number | null;
    limit?: number;
    page?: number;
  } = {},
): Promise<{ items: MovieApiRecord[]; total: number | null }> {
  const limit = options.limit ?? 50;
  const page = options.page ?? 1;
  const params = new URLSearchParams({ limit: String(limit), page: String(page), offset: String((page - 1) * limit) });
  if (options.q?.trim()) params.set("q", options.q.trim());
  const year = options.year == null ? "" : String(options.year).slice(0, 4);
  if (year) params.set("year", year);
  if (options.quality) params.set("quality", options.quality);
  if (options.language) params.set("language", options.language);
  if (options.tmdbId) params.set("tmdb_id", String(options.tmdbId));

  const data = await getMovieApiJson<
    | {
        results?: MovieApiRecord[];
        items?: MovieApiRecord[];
        movies?: MovieApiRecord[];
        total?: number;
        count?: number;
      }
    | MovieApiRecord[]
  >("/movies", params);
  if (Array.isArray(data)) return { items: data, total: data.length };
  const items = data.results ?? data.items ?? data.movies ?? [];
  const total = typeof data.total === "number" ? data.total : typeof data.count === "number" ? data.count : null;
  return { items: Array.isArray(items) ? items : [], total };
}

export async function getMovieStreamInfo(id: string): Promise<MovieApiStreamInfo> {
  return getMovieApiJson<MovieApiStreamInfo>(`/stream/${encodeURIComponent(id)}`);
}
