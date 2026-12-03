/** Helpers that decide whether a library file belongs to a requested title / episode. */

export interface EpisodeSpan {
  season: number;
  from: number;
  to: number;
  isCombined: boolean;
  label: string;
}

/**
 * Extracts episode or combined-pack info from a file/title string.
 * Supports:
 *  - S01E01-E08, S01 E01-08, S01EP01-08, S01 E01 to E08, 1x01-08
 *  - S01 Complete, Season 1 Full, S01 Combined, Season 1 All Episodes
 *  - S01E03, S01 E03, 1x03, Season 1 Episode 3
 */
export function parseEpisodeSpan(text: string): EpisodeSpan | null {
  const range = text.match(
    /\bS0?(\d{1,2})[\s._-]*(?:E|EP|Episode)?\s*0?(\d{1,3})\s*(?:-|to|~|–|—)\s*(?:E|EP|Episode)?\s*0?(\d{1,3})\b/i,
  );
  if (range) {
    const season = Number(range[1]);
    const from = Number(range[2]);
    const to = Number(range[3]);
    if (to >= from) {
      const isCombined = to > from;
      return {
        season,
        from,
        to,
        isCombined,
        label: isCombined
          ? `Combined (E${String(from).padStart(2, "0")}–E${String(to).padStart(2, "0")})`
          : `Episode ${from}`,
      };
    }
  }

  const xRange = text.match(/\b0?(\d{1,2})x0?(\d{1,3})\s*(?:-|to|~)\s*0?(\d{1,3})\b/i);
  if (xRange) {
    const season = Number(xRange[1]);
    const from = Number(xRange[2]);
    const to = Number(xRange[3]);
    if (to >= from) {
      return {
        season,
        from,
        to,
        isCombined: to > from,
        label: to > from ? `Combined (E${String(from).padStart(2, "0")}–E${String(to).padStart(2, "0")})` : `Episode ${from}`,
      };
    }
  }

  const fullSeason = text.match(
    /\b(?:S0?(\d{1,2})|Season\s*0?(\d{1,2}))\b[^\n]{0,30}\b(?:complete|full(?:\s*season)?|all\s*ep(?:isode)?s?|combined|merged|pack)\b/i,
  );
  if (fullSeason) {
    const season = Number(fullSeason[1] || fullSeason[2]);
    return {
      season,
      from: 1,
      to: 99,
      isCombined: true,
      label: `Combined (Full Season ${season})`,
    };
  }

  const single = text.match(
    /\bS0?(\d{1,2})[\s._-]*(?:E|EP|Episode)\s*0?(\d{1,3})(?!\d)|\b0?(\d{1,2})x0?(\d{1,3})(?!\d)|\bSeason\s*0?(\d{1,2})\b[^\n]{0,20}?\b(?:E|EP|Episode)\s*0?(\d{1,3})(?!\d)/i,
  );
  if (single) {
    const season = Number(single[1] || single[3] || single[5]);
    const ep = Number(single[2] || single[4] || single[6]);
    return {
      season,
      from: ep,
      to: ep,
      isCombined: false,
      label: `Episode ${ep}`,
    };
  }

  return null;
}

/** S01E03, S01 E03, 1x03, "Season 1 Episode 3", ranges like S01E01-05, and full-season combined packs. */
export function matchesEpisode(text: string, season: number, episode: number): boolean {
  const direct = new RegExp(
    `\\bS0?${season}[\\s._-]*(?:E|EP|Episode)\\s*0?${episode}(?!\\d)|\\b0?${season}x0?${episode}(?!\\d)|\\bSeason\\s*0?${season}\\b[^\\n]{0,20}?\\b(?:E|EP|Episode)\\s*0?${episode}(?!\\d)`,
    "i",
  );
  if (direct.test(text)) return true;

  const span = parseEpisodeSpan(text);
  if (span && span.season === season && episode >= span.from && episode <= span.to) {
    return true;
  }

  return false;
}

export function norm(s: string): string {
  return s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}

const STOP = new Set(["the", "a", "an", "of", "and", "in", "on", "to", "for", "season", "series", "movie", "film"]);

function tokens(s: string): string[] {
  return norm(s).split(" ").filter((w) => w && !STOP.has(w));
}

/** Fuzzy title test: ≥70% of the candidate's words appear in the file name (or it appears squashed, e.g. "KotaFactory"). */
export function fuzzyTitleMatch(text: string, candidate: string): boolean {
  const need = tokens(candidate);
  if (need.length === 0) return false;
  const hay = norm(text);
  const haySet = new Set(hay.split(" "));
  const squashedHay = hay.replace(/ /g, "");
  if (squashedHay.includes(need.join(""))) return true;
  const hit = need.filter((w) => haySet.has(w) || (w.length > 4 && hay.includes(w))).length;
  return hit >= Math.max(1, Math.ceil(need.length * 0.7));
}
