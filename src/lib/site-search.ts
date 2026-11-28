// Search across the whole site: concepts, glossary terms and routes. With about
// a hundred short entries, accent-insensitive word matching is enough; it needs
// no dependency and behaves like the other searches of the site.
import { AWS_SECTION_NAME, awsConceptHref } from './aws';
import type { AwsConceptData } from './content-schema';
import type { Area, ConceptSummary } from './filters';
import type { Term } from './glossary';
import { termAnchor } from './glossary';
import { getLevel, type LevelId } from './levels';
import { routeHref, type Route } from './routes';
import { normalizeText } from './search';

export type SearchKind = 'concept' | 'term' | 'route';
export type KindFilter = SearchKind | 'all';

export interface SearchEntry {
  kind: SearchKind;
  title: string;
  description: string;
  /** AWS concepts have none. */
  level?: LevelId;
  /** Extra words the entry can be found by. */
  area: string;
  href: string;
}

/** Order of the groups, and their names as a filter and as a heading. */
export const SEARCH_KINDS: readonly { id: SearchKind; name: string; heading: string }[] = [
  { id: 'concept', name: 'Conceptos', heading: 'Conceptos' },
  { id: 'term', name: 'Glosario', heading: 'Glosario' },
  { id: 'route', name: 'Rutas', heading: 'Rutas por nivel' },
];

export const SEARCH_INDEX_URL = '/search-index.json';
/** A request for the index that takes longer is abandoned. */
export const SEARCH_INDEX_TIMEOUT_MS = 5_000;

interface Input {
  concepts: readonly ConceptSummary[];
  areas: readonly Area[];
  terms: readonly Term[];
  routes: readonly Route[];
  /** Published concepts of the AWS section, listed among the concepts. */
  aws?: readonly Pick<AwsConceptData, 'slug' | 'title' | 'summary' | 'services'>[];
}

export function buildSearchIndex({
  concepts,
  areas,
  terms,
  routes,
  aws = [],
}: Input): SearchEntry[] {
  const areaNames = new Map(areas.map((area) => [area.id, area.name]));

  return [
    ...concepts.map(({ slug, title, summary, level, area }): SearchEntry => ({
      kind: 'concept',
      title,
      description: summary,
      level,
      area: areaNames.get(area) ?? area,
      href: `/conceptos/${slug}`,
    })),
    ...aws.map(({ slug, title, summary, services }): SearchEntry => ({
      kind: 'concept',
      title,
      description: summary,
      area: [AWS_SECTION_NAME, ...services].join(' '),
      href: awsConceptHref(slug),
    })),
    ...terms.map(({ id, term, definition, level, areaName }): SearchEntry => ({
      kind: 'term',
      title: term,
      description: definition,
      level,
      area: `${areaName} Glosario`,
      href: `/glosario#${termAnchor(id)}`,
    })),
    ...routes.map(({ level, summary }): SearchEntry => ({
      kind: 'route',
      title: `Ruta ${getLevel(level).name}`,
      description: summary,
      level,
      area: '',
      href: routeHref(level),
    })),
  ];
}

/** Lower is better: the title starts with the query, holds every word, or neither. */
function rank(title: string, query: string, words: readonly string[]): number {
  if (title.startsWith(query)) return 0;

  return words.every((word) => title.includes(word)) ? 1 : 2;
}

/**
 * Entries that hold every word of the query, grouped by kind and, inside each
 * group, with the matches of the title first. A blank query returns everything.
 */
export function searchEntries(entries: readonly SearchEntry[], query: string): SearchEntry[] {
  const normalized = normalizeText(query.trim());
  const words = normalized.split(/\s+/).filter(Boolean);
  const matches = entries.flatMap((entry) => {
    const title = normalizeText(entry.title);
    const text = `${title} ${normalizeText(`${entry.description} ${entry.area}`)}`;
    if (!words.every((word) => text.includes(word))) return [];

    const group = SEARCH_KINDS.findIndex((kind) => kind.id === entry.kind);

    return [{ entry, group, rank: rank(title, normalized, words) }];
  });

  // The sort is stable, so ties keep the order of the content.
  return matches.sort((a, b) => a.group - b.group || a.rank - b.rank).map((match) => match.entry);
}

export function filterByKind(
  entries: readonly SearchEntry[],
  kind: KindFilter,
): SearchEntry[] {
  return entries.filter((entry) => kind === 'all' || entry.kind === kind);
}

export function countByKind(entries: readonly SearchEntry[], kind: KindFilter): number {
  return filterByKind(entries, kind).length;
}

/** Result selected after the key, or `null` when the key does not move. */
export function moveSelection(key: string, current: number, count: number): number | null {
  if (key === 'ArrowDown') return Math.min(current + 1, Math.max(count - 1, 0));
  if (key === 'ArrowUp') return Math.max(current - 1, 0);

  return null;
}

export function getLevelTag(level: LevelId): string {
  return level === 'semisenior' ? 'SEMI' : level.toUpperCase();
}

export function formatSearchCount(count: number): string {
  return `${count} ${count === 1 ? 'resultado' : 'resultados'}`;
}
