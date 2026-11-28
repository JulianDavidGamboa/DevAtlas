// Filtering and counting rules of the home page, as defined by the approved design.
import { LEVEL_IDS, type LevelId } from './levels';
import { matchesQuery } from './search';
import type { ThumbnailKind } from './thumbnails';

/** Value of a filter that does not restrict anything. */
export const ALL = 'all';
export const DEFAULT_AREA = 'arq';

export interface Area {
  id: string;
  name: string;
  /** SVG path drawn on a 24x24 grid. */
  iconPath: string;
}

/** The part of a concept that lists and cards need. */
export interface ConceptSummary {
  slug: string;
  title: string;
  summary: string;
  area: string;
  level: LevelId;
  thumbnail: ThumbnailKind;
  /** Position among the concepts of the same level. */
  order?: number | undefined;
}

export type LevelFilter = LevelId | typeof ALL;

export interface Filters {
  area: string;
  level: LevelFilter;
  query: string;
}

export const DEFAULT_FILTERS: Filters = { area: DEFAULT_AREA, level: ALL, query: '' };

/** Concepts without a level (the AWS ones) all rank the same. */
const levelRank = ({ level }: Partial<Pick<ConceptSummary, 'level'>>) =>
  level ? LEVEL_IDS.indexOf(level) : 0;
const position = (concept: Pick<ConceptSummary, 'order'>) =>
  concept.order ?? Number.MAX_SAFE_INTEGER;

/** By level, then explicit order, then title. */
export function sortConcepts<
  Concept extends Omit<ConceptSummary, 'area' | 'level'> & Partial<Pick<ConceptSummary, 'level'>>,
>(
  concepts: readonly Concept[],
): Concept[] {
  return [...concepts].sort(
    (a, b) =>
      levelRank(a) - levelRank(b) ||
      position(a) - position(b) ||
      a.title.localeCompare(b.title, 'es'),
  );
}

function matches(concept: ConceptSummary, { area, level, query }: Filters): boolean {
  return (
    (area === ALL || concept.area === area) &&
    (level === ALL || concept.level === level) &&
    matchesQuery(`${concept.title} ${concept.summary}`, query)
  );
}

export function filterConcepts(
  concepts: readonly ConceptSummary[],
  filters: Filters,
): ConceptSummary[] {
  return sortConcepts(concepts.filter((concept) => matches(concept, filters)));
}

/** Results the given area would show with the current level and query. */
export function countByArea(
  concepts: readonly ConceptSummary[],
  filters: Filters,
  area: string,
): number {
  return concepts.filter((concept) => matches(concept, { ...filters, area })).length;
}

/** Results the given level would show with the current area and query. */
export function countByLevel(
  concepts: readonly ConceptSummary[],
  filters: Filters,
  level: LevelFilter,
): number {
  return concepts.filter((concept) => matches(concept, { ...filters, level })).length;
}

export function getConceptNoun(count: number): string {
  return count === 1 ? 'concepto' : 'conceptos';
}

export function formatResultCount(count: number): string {
  return `${count} ${getConceptNoun(count)}`;
}
