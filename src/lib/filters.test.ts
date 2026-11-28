import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  countByArea,
  countByLevel,
  filterConcepts,
  formatResultCount,
  sortConcepts,
  type ConceptSummary,
  type Filters,
} from './filters';
import { LEVELS, LEVEL_IDS } from './levels';
import { SEED_AREA_IDS, SEED_CONCEPTS } from './seed.fixtures';

// Expected values follow the logic and data of design/Main.dc.html.

const filters = (changes: Partial<Filters> = {}): Filters => ({ ...DEFAULT_FILTERS, ...changes });
const titles = (list: readonly ConceptSummary[]) => list.map((concept) => concept.title);

function concept(changes: Partial<ConceptSummary>): ConceptSummary {
  return {
    slug: 'sample',
    title: 'Sample',
    summary: '',
    area: 'arq',
    level: 'junior',
    thumbnail: 'flow',
    ...changes,
  };
}

describe('levels', () => {
  it('goes from trainee to master', () => {
    expect(LEVEL_IDS).toEqual(['trainee', 'junior', 'semisenior', 'senior', 'master']);
    expect(LEVELS.map((level) => level.id)).toEqual(LEVEL_IDS);
  });
});

describe('DEFAULT_FILTERS', () => {
  it('starts on Arquitectura with every level and no query', () => {
    expect(DEFAULT_FILTERS).toEqual({ area: 'arq', level: 'all', query: '' });
  });
});

describe('filterConcepts', () => {
  it('lists the architecture concepts by default', () => {
    expect(titles(filterConcepts(SEED_CONCEPTS, filters()))).toEqual([
      'Cliente–servidor',
      'Caché',
      'Arquitectura hexagonal',
      'Monolito vs microservicios',
      'Balanceo de carga',
      'Colas y mensajería',
      'Circuit breaker',
      'Multi-región y failover',
      'Event sourcing y CQRS',
    ]);
  });

  it('combines area and level', () => {
    expect(titles(filterConcepts(SEED_CONCEPTS, filters({ level: 'senior' })))).toEqual([
      'Balanceo de carga',
      'Colas y mensajería',
      'Circuit breaker',
    ]);
  });

  it('returns nothing for a combination without concepts', () => {
    expect(filterConcepts(SEED_CONCEPTS, filters({ level: 'junior' }))).toEqual([]);
  });

  it('searches inside the active area and level only', () => {
    expect(filterConcepts(SEED_CONCEPTS, filters({ area: 'db', query: 'cache' }))).toEqual([]);
    expect(titles(filterConcepts(SEED_CONCEPTS, filters({ query: 'CACHE' })))).toEqual(['Caché']);
  });

  it('searches the title followed by the summary', () => {
    const query = 'carga repartir';

    expect(titles(filterConcepts(SEED_CONCEPTS, filters({ query })))).toEqual([
      'Balanceo de carga',
    ]);
  });

  it('shows every concept ordered by level when nothing is filtered', () => {
    const list = filterConcepts(SEED_CONCEPTS, filters({ area: 'all' }));
    const ranks = list.map((item) => LEVEL_IDS.indexOf(item.level));

    expect(list).toHaveLength(SEED_CONCEPTS.length);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(titles(list).slice(0, 2)).toEqual([
      'Variables y tipos de datos',
      'Condicionales y bucles',
    ]);
  });
});

describe('sortConcepts', () => {
  it('orders by level, then explicit order, then title', () => {
    const list = [
      concept({ title: 'Zeta', level: 'junior' }),
      concept({ title: 'Árbol', level: 'junior' }),
      concept({ title: 'Second', level: 'junior', order: 20 }),
      concept({ title: 'First', level: 'junior', order: 10 }),
      concept({ title: 'Early', level: 'trainee' }),
    ];

    expect(titles(sortConcepts(list))).toEqual(['Early', 'First', 'Second', 'Árbol', 'Zeta']);
  });

  it('does not modify the input', () => {
    const list = [concept({ level: 'master' }), concept({ level: 'trainee' })];
    sortConcepts(list);

    expect(list.map((item) => item.level)).toEqual(['master', 'trainee']);
  });
});

describe('countByArea', () => {
  const counts = (changes: Partial<Filters>) =>
    Object.fromEntries(
      ['all', ...SEED_AREA_IDS].map((id) => [
        id,
        countByArea(SEED_CONCEPTS, filters(changes), id),
      ]),
    );

  it('counts every area regardless of the selected one', () => {
    const expected = {
      all: 63,
      prog: 8,
      web: 6,
      db: 7,
      arq: 9,
      devops: 7,
      dist: 6,
      sec: 7,
      qa: 6,
      net: 7,
    };

    expect(counts({})).toEqual(expected);
    expect(counts({ area: 'db' })).toEqual(expected);
  });

  it('respects the selected level', () => {
    expect(counts({ level: 'senior' })).toEqual({
      all: 14,
      prog: 1,
      web: 1,
      db: 2,
      arq: 3,
      devops: 2,
      dist: 2,
      sec: 1,
      qa: 1,
      net: 1,
    });
  });

  it('respects the search query', () => {
    expect(counts({ query: 'caché' })).toMatchObject({ all: 1, arq: 1, db: 0 });
  });
});

describe('countByLevel', () => {
  const counts = (changes: Partial<Filters>) =>
    (['all', ...LEVEL_IDS] as const).map((id) =>
      countByLevel(SEED_CONCEPTS, filters(changes), id),
    );

  it('counts every level inside the selected area', () => {
    expect(counts({})).toEqual([9, 1, 0, 3, 3, 2]);
  });

  it('ignores the selected level', () => {
    expect(counts({ level: 'master' })).toEqual([9, 1, 0, 3, 3, 2]);
  });

  it('counts across areas when every area is selected', () => {
    expect(counts({ area: 'all' })[0]).toBe(63);
  });

  it('respects the search query', () => {
    expect(counts({ query: 'cache' })).toEqual([1, 0, 0, 1, 0, 0]);
  });
});

describe('formatResultCount', () => {
  it.each([
    [0, '0 conceptos'],
    [1, '1 concepto'],
    [9, '9 conceptos'],
  ])('formats %i', (count, text) => {
    expect(formatResultCount(count)).toBe(text);
  });
});
