import { describe, expect, it } from 'vitest';
import { MAIN_NAV, getAriaCurrent, normalizePath } from './navigation';

describe('normalizePath', () => {
  it.each([
    ['/', '/'],
    ['', '/'],
    ['/rutas', '/rutas'],
    ['/rutas/', '/rutas'],
    ['/rutas/index.html', '/rutas'],
    ['/index.html', '/'],
    ['/glosario.html', '/glosario'],
  ])('normalizes %j to %j', (input, expected) => {
    expect(normalizePath(input)).toBe(expected);
  });
});

describe('getAriaCurrent', () => {
  const concepts = { href: '/', sections: ['/conceptos'] };
  const routes = { href: '/rutas', sections: ['/test'] };

  it('returns "page" when the path is the link target', () => {
    expect(getAriaCurrent(concepts, '/')).toBe('page');
    expect(getAriaCurrent(routes, '/rutas/')).toBe('page');
  });

  it('returns "true" for pages that belong to the section', () => {
    expect(getAriaCurrent(concepts, '/conceptos/balanceo-de-carga')).toBe('true');
    expect(getAriaCurrent(routes, '/test')).toBe('true');
  });

  it('returns "true" for paths nested under the link target', () => {
    expect(getAriaCurrent(routes, '/rutas/senior')).toBe('true');
  });

  it('does not treat the home link as a prefix of every path', () => {
    expect(getAriaCurrent(concepts, '/glosario')).toBeUndefined();
  });

  it('only matches whole path segments', () => {
    expect(getAriaCurrent(routes, '/rutas-antiguas')).toBeUndefined();
    expect(getAriaCurrent(routes, '/testing')).toBeUndefined();
  });
});

describe('MAIN_NAV', () => {
  const activeLabels = (path: string) =>
    MAIN_NAV.filter((item) => getAriaCurrent(item, path)).map((item) => item.label);

  it('lists the three destinations of the design, then the AWS section', () => {
    expect(MAIN_NAV.map((item) => [item.label, item.href])).toEqual([
      ['Conceptos', '/'],
      ['Rutas por nivel', '/rutas'],
      ['Glosario', '/glosario'],
      ['AWS Developer', '/aws'],
    ]);
  });

  it('shortens two labels for narrow screens, to the start of their full name', () => {
    const short = MAIN_NAV.flatMap((item) =>
      item.shortLabel ? [[item.label, item.shortLabel]] : [],
    );

    expect(short).toEqual([
      ['Rutas por nivel', 'Rutas'],
      ['AWS Developer', 'AWS'],
    ]);
    // The visible text must be part of the accessible name (WCAG 2.5.3).
    for (const [label, shortLabel] of short) expect(label!.startsWith(shortLabel!)).toBe(true);
  });

  it.each([
    ['/', ['Conceptos']],
    ['/conceptos/cache', ['Conceptos']],
    ['/rutas', ['Rutas por nivel']],
    ['/test', ['Rutas por nivel']],
    ['/glosario', ['Glosario']],
    ['/aws', ['AWS Developer']],
    ['/aws/un-concepto', ['AWS Developer']],
    ['/buscar', []],
  ])('marks the right item on %s', (path, expected) => {
    expect(activeLabels(path)).toEqual(expected);
  });
});
