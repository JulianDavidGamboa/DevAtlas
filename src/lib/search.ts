const COMBINING_MARKS = /[̀-ͯ]/g;

/** Lowercases and removes accents, so "Caché" and "cache" compare as equal. */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(COMBINING_MARKS, '').toLowerCase();
}

/** Whether the text contains the query as one phrase. A blank query matches all. */
export function matchesQuery(text: string, query: string): boolean {
  return normalizeText(text).includes(normalizeText(query.trim()));
}
