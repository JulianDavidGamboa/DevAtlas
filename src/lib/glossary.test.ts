import { describe, expect, it } from 'vitest';
import {
  buildGlossary,
  countTermsByArea,
  filterTerms,
  formatTermCount,
  getInitial,
  getInitials,
} from './glossary';

const areas = [
  { id: 'db', name: 'Bases de datos', iconPath: 'M0 0' },
  { id: 'net', name: 'Redes', iconPath: 'M0 0' },
];
const entry = (id: string, term: string, area: string, concept: string | null = null) => ({
  id,
  data: { term, area, level: 'junior' as const, definition: `Definition of ${term}.`, concept },
});
const terms = buildGlossary({
  terms: [
    entry('replica', 'Réplica', 'db', 'replicas'),
    entry('indice', 'Índice', 'db'),
    entry('latencia', 'Latencia', 'net'),
  ],
  areas,
  concepts: [{ slug: 'replicas', title: 'Replicación' }],
});
const names = (list: typeof terms) => list.map((term) => term.term);

describe('buildGlossary', () => {
  it('sorts in Spanish order and resolves area and concept', () => {
    expect(names(terms)).toEqual(['Índice', 'Latencia', 'Réplica']);
    expect(terms[2]).toEqual({
      id: 'replica',
      term: 'Réplica',
      area: 'db',
      areaName: 'Bases de datos',
      level: 'junior',
      definition: 'Definition of Réplica.',
      concept: { slug: 'replicas', title: 'Replicación' },
    });
    expect(terms[0]!.concept).toBeUndefined();
  });
});

describe('filterTerms', () => {
  it.each(['replica', 'RÉPLICA', ' réplica '])('ignores accents and case: %s', (query) => {
    expect(names(filterTerms(terms, { area: 'all', query }))).toEqual(['Réplica']);
  });

  it('searches the definition too', () => {
    expect(names(filterTerms(terms, { area: 'all', query: 'of latencia' }))).toEqual(['Latencia']);
  });

  it('combines the area with the query', () => {
    expect(names(filterTerms(terms, { area: 'db', query: '' }))).toEqual(['Índice', 'Réplica']);
    expect(filterTerms(terms, { area: 'net', query: 'indice' })).toEqual([]);
  });
});

describe('counts and initials', () => {
  it('counts what each area would show with the current query', () => {
    expect(countTermsByArea(terms, '', 'all')).toBe(3);
    expect(countTermsByArea(terms, '', 'db')).toBe(2);
    expect(countTermsByArea(terms, 'latencia', 'db')).toBe(0);
  });

  it('groups accented initials with the plain letter', () => {
    expect(getInitial('Índice')).toBe('I');
    expect(getInitial('2FA')).toBe('#');
  });

  it('lists the alphabet, plus a sign only when a term needs it', () => {
    expect(getInitials(terms)).toHaveLength(26);
    expect(getInitials([{ ...terms[0]!, term: '2FA' }])[0]).toBe('#');
  });

  it('words the count', () => {
    expect(formatTermCount(1)).toBe('1 término');
    expect(formatTermCount(0)).toBe('0 términos');
  });
});
