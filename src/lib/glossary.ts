// Search, filter and alphabetical index rules of the glossary.
import type { GlossaryData } from './content-schema';
import { ALL, type Area, type ConceptSummary } from './filters';
import type { LevelId } from './levels';
import { matchesQuery, normalizeText } from './search';

export interface Term {
  id: string;
  term: string;
  area: string;
  areaName: string;
  level: LevelId;
  definition: string;
  /** Related concept, when there is one. */
  concept?: { slug: string; title: string } | undefined;
}

export interface TermFilters {
  area: string;
  query: string;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
/** Groups the terms that do not start with a letter. */
const OTHER_INITIAL = '#';

interface Input {
  terms: readonly { id: string; data: GlossaryData }[];
  areas: readonly Area[];
  concepts: readonly Pick<ConceptSummary, 'slug' | 'title'>[];
}

/** The terms in alphabetical order, with the names they link to. */
export function buildGlossary({ terms, areas, concepts }: Input): Term[] {
  const areaNames = new Map(areas.map((area) => [area.id, area.name]));
  const titles = new Map(concepts.map((concept) => [concept.slug, concept.title]));

  return terms
    .map(({ id, data: { term, area, level, definition, concept } }) => ({
      id,
      term,
      area,
      areaName: areaNames.get(area) ?? area,
      level,
      definition,
      concept: concept === null ? undefined : { slug: concept, title: titles.get(concept)! },
    }))
    .sort((a, b) => a.term.localeCompare(b.term, 'es'));
}

export function filterTerms(terms: readonly Term[], { area, query }: TermFilters): Term[] {
  return terms.filter(
    (term) =>
      (area === ALL || term.area === area) &&
      matchesQuery(`${term.term} ${term.definition}`, query),
  );
}

/** Results the given area would show with the current query. */
export function countTermsByArea(terms: readonly Term[], query: string, area: string): number {
  return filterTerms(terms, { area, query }).length;
}

export function getInitial(name: string): string {
  const initial = normalizeText(name).charAt(0).toUpperCase();

  return ALPHABET.includes(initial) ? initial : OTHER_INITIAL;
}

/** Entries of the index for the given terms, whether they are in use or not. */
export function getInitials(terms: readonly Term[]): string[] {
  const other = terms.some((term) => getInitial(term.term) === OTHER_INITIAL);

  return other ? [OTHER_INITIAL, ...ALPHABET] : ALPHABET;
}

export function formatTermCount(count: number): string {
  return `${count} ${count === 1 ? 'término' : 'términos'}`;
}

export function termAnchor(id: string): string {
  return `termino-${id}`;
}

export function letterAnchor(initial: string): string {
  return `letra-${initial === OTHER_INITIAL ? 'otros' : initial}`;
}
