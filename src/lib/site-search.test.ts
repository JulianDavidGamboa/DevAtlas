import { describe, expect, it } from 'vitest';
import {
  buildSearchIndex,
  countByKind,
  filterByKind,
  formatSearchCount,
  getLevelTag,
  moveSelection,
  searchEntries,
  type SearchEntry,
} from './site-search';

const index = buildSearchIndex({
  areas: [{ id: 'arq', name: 'Arquitectura', iconPath: 'M0 0' }],
  concepts: [
    {
      slug: 'proxy',
      title: 'Proxy inverso',
      summary: 'Puede guardar en caché las respuestas.',
      area: 'arq',
      level: 'semisenior',
      thumbnail: 'flow',
    },
    {
      slug: 'cache',
      title: 'Caché',
      summary: 'Guardar resultados caros.',
      area: 'arq',
      level: 'semisenior',
      thumbnail: 'flow',
    },
  ],
  terms: [
    {
      id: 'cdn',
      term: 'CDN',
      definition: 'Red que entrega contenido cercano, con caché.',
      area: 'arq',
      areaName: 'Arquitectura',
      level: 'semisenior',
    },
  ],
  routes: [
    {
      level: 'junior',
      summary: 'APIs, bases de datos y contenedores',
      outcomes: [],
      recommendation: 'r',
      stages: [],
    },
  ],
});
const titles = (entries: readonly SearchEntry[]) => entries.map((entry) => entry.title);

describe('buildSearchIndex', () => {
  it('describes concepts, terms and routes with where they lead', () => {
    expect(index.map((entry) => [entry.kind, entry.title, entry.href])).toEqual([
      ['concept', 'Proxy inverso', '/conceptos/proxy'],
      ['concept', 'Caché', '/conceptos/cache'],
      ['term', 'CDN', '/glosario#termino-cdn'],
      ['route', 'Ruta Junior', '/rutas?nivel=junior'],
    ]);
  });
});

describe('AWS concepts in the search', () => {
  const withAws = buildSearchIndex({
    concepts: [],
    areas: [],
    terms: [],
    routes: [],
    aws: [
      {
        slug: 'cola',
        title: 'Cola de prueba',
        summary: 'Resumen.',
        services: ['Servicio Zeta', 'Otro Servicio'],
      },
    ],
  });

  it('are concepts that lead to the AWS section', () => {
    expect(withAws).toEqual([
      {
        kind: 'concept',
        title: 'Cola de prueba',
        description: 'Resumen.',
        area: 'AWS Developer Servicio Zeta Otro Servicio',
        href: '/aws/cola',
      },
    ]);
  });

  it('are found by the name of the section', () => {
    expect(titles(searchEntries(withAws, 'aws developer'))).toEqual(['Cola de prueba']);
  });

  it('are found by the names of their services', () => {
    expect(titles(searchEntries(withAws, 'zeta'))).toEqual(['Cola de prueba']);
    expect(titles(searchEntries(withAws, 'otro servicio'))).toEqual(['Cola de prueba']);
  });
});

describe('searchEntries', () => {
  it('returns everything, grouped by kind, for a blank query', () => {
    expect(titles(searchEntries(index, '  '))).toEqual([
      'Proxy inverso',
      'Caché',
      'CDN',
      'Ruta Junior',
    ]);
  });

  it('ignores accents and ranks title matches first within a kind', () => {
    expect(titles(searchEntries(index, 'cache'))).toEqual(['Caché', 'Proxy inverso', 'CDN']);
  });

  it('requires every word, in any order', () => {
    expect(titles(searchEntries(index, 'datos apis'))).toEqual(['Ruta Junior']);
    expect(searchEntries(index, 'datos zzz')).toEqual([]);
  });

  it('matches the area and the kind of result', () => {
    expect(titles(searchEntries(index, 'arquitectura'))).toEqual(['Proxy inverso', 'Caché', 'CDN']);
    expect(titles(searchEntries(index, 'ruta'))).toEqual(['Ruta Junior']);
  });

  it('filters and counts by kind', () => {
    const results = searchEntries(index, 'cache');

    expect(titles(filterByKind(results, 'term'))).toEqual(['CDN']);
    expect(filterByKind(results, 'all')).toHaveLength(3);
    expect(countByKind(results, 'concept')).toBe(2);
    expect(countByKind(results, 'route')).toBe(0);
    expect(countByKind(results, 'all')).toBe(3);
  });
});

describe('keyboard rules', () => {
  it.each([
    ['ArrowDown', 0, 3, 1],
    ['ArrowDown', 2, 3, 2],
    ['ArrowUp', 2, 3, 1],
    ['ArrowUp', 0, 3, 0],
    ['ArrowDown', 0, 0, 0],
  ])('moves with %s from %i of %i', (key, current, count, expected) => {
    expect(moveSelection(key, current, count)).toBe(expected);
  });

  it('leaves other keys alone', () => {
    expect(moveSelection('Home', 1, 3)).toBeNull();
  });
});

describe('labels', () => {
  it('abbreviates semisenior as the design does', () => {
    expect(getLevelTag('semisenior')).toBe('SEMI');
    expect(getLevelTag('master')).toBe('MASTER');
  });

  it('words the result count', () => {
    expect(formatSearchCount(1)).toBe('1 resultado');
    expect(formatSearchCount(0)).toBe('0 resultados');
  });
});
