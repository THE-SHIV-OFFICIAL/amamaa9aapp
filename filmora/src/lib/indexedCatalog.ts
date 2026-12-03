import { isAdultText } from "@/lib/adult";
import { listMovieApi, type MovieApiRecord } from "@/lib/movieApi";

export interface IndexedMovie {
  id: string;
  title: string;
  year: number | null;
  quality: string | null;
  language: string | null;
  fileSize: number | null;
  fileId: string | null;
  caption: string | null;
  poster: string | null;
  backdrop: string | null;
  rating: number | null;
  genre: string[];
  overview: string | null;
  adult: boolean;
}

function num(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function toList(v: string[] | string | undefined): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (typeof v === "string") return v.split(/[|,/]+/).map((x) => x.trim()).filter(Boolean);
  return [];
}

export function mapRecord(r: MovieApiRecord): IndexedMovie | null {
  const id = r.id == null ? "" : String(r.id);
  if (!id) return null;
  const title = r.name?.trim() || r.title?.trim() || r.file_name?.trim() || "";
  if (!title) return null;
  const qMatch = (r.quality ?? "").match(/(2160|1080|720|480|360)p/i);
  const langs = toList(r.languages);
  return {
    id,
    title,
    year: num(r.year),
    quality: qMatch ? `${qMatch[1]}p` : r.quality?.trim() || null,
    language: langs.length ? langs.join(" / ") : null,
    fileSize: num(r.size),
    fileId: id,
    caption: r.caption?.trim() || null,
    poster: r.poster ?? null,
    backdrop: r.backdrop ?? null,
    rating: num(r.rating),
    genre: toList(r.genre),
    overview: r.overview ?? null,
    adult: isAdultText(r.name, r.title, r.file_name, r.caption),
  };
}

type CacheEntry = { at: number; items: IndexedMovie[] };
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<IndexedMovie[]>>();
const TTL_MS = 60_000;
const PAGE = 200;
const MAX_PAGES = 5;

async function fetchCatalog(opts: { q?: string; quality?: string; language?: string }): Promise<IndexedMovie[]> {
  const seen = new Set<string>();
  const items: IndexedMovie[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { items: batch } = await listMovieApi({ ...opts, limit: PAGE, page });
    let added = 0;
    for (const rec of batch) {
      const m = mapRecord(rec);
      if (!m || seen.has(m.id)) continue;
      seen.add(m.id);
      items.push(m);
      added++;
    }
    if (batch.length < PAGE || added === 0) break;
  }
  return items;
}

/**
 * Loads a window of the catalogue (up to ~1000 files) so we can filter adult/non-adult locally.
 * - 60s cache, identical concurrent requests share one upstream call
 * - if the upstream API is down we keep serving the last good (stale) copy
 */
export async function loadCatalog(opts: { q?: string; quality?: string; language?: string }): Promise<IndexedMovie[]> {
  const key = JSON.stringify([opts.q ?? "", opts.quality ?? "", opts.language ?? ""]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.items;

  let pending = inflight.get(key);
  if (!pending) {
    pending = fetchCatalog(opts)
      .then((items) => {
        cache.set(key, { at: Date.now(), items });
        if (cache.size > 100) cache.delete(cache.keys().next().value as string);
        return items;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, pending);
  }

  try {
    return await pending;
  } catch (error) {
    if (hit) return hit.items; // stale copy beats an error page
    throw error;
  }
}

export function isSeriesTitle(title: string): boolean {
  return /\bS\d{1,2}[\s._-]*E\d{1,3}\b/i.test(title);
}
