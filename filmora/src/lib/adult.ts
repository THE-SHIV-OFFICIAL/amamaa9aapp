/**
 * Detects files that are marked 18+ / adult in their title, file name or caption.
 * Used to keep such files out of the normal catalogue and show them only
 * inside the age-gated /18-plus section.
 */
const ADULT_PATTERNS: RegExp[] = [
  /(^|[^a-z0-9])18\s?\+/i, // 18+ / 18 +
  /\b(?:adult|adults\s+only)\b/i,
  /\buncensored\b/i,
  /\bxxx\b/i,
  /\bnsfw\b/i,
  /\berotic(?:a)?\b/i,
  /\bunrated\b/i,
  /\b18\s?plus\b/i,
];

export function isAdultText(...parts: Array<string | null | undefined>): boolean {
  const text = parts.filter(Boolean).join(" ");
  if (!text) return false;
  return ADULT_PATTERNS.some((re) => re.test(text));
}
