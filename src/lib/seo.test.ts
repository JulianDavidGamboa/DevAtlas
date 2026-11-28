import { describe, expect, it } from 'vitest';
import {
  INDEXABLE_SECTIONS,
  buildRobots,
  awsStructuredData,
  buildSitemap,
  canonicalPath,
  conceptStructuredData,
  serializeJsonLd,
  websiteStructuredData,
} from './seo';

const SITE = 'https://devatlas.test';

describe('canonicalPath', () => {
  // The build writes <path>/index.html, which hosts serve at the slashed address.
  it.each([
    ['/', '/'],
    ['/index.html', '/'],
    ['/rutas', '/rutas/'],
    ['/rutas/', '/rutas/'],
    ['/rutas/index.html', '/rutas/'],
    ['/conceptos/cache', '/conceptos/cache/'],
  ])('writes %s as %s', (pathname, expected) => {
    expect(canonicalPath(pathname)).toBe(expected);
  });
});

describe('serializeJsonLd', () => {
  it('cannot close the script element that carries it', () => {
    const data = { name: '</script><script>alert(1)</script> & co' };
    const text = serializeJsonLd(data);

    expect(text).not.toContain('<');
    expect(JSON.parse(text)).toEqual(data);
  });
});

describe('websiteStructuredData', () => {
  it('describes the site without claiming features it lacks', () => {
    expect(websiteStructuredData(SITE, 'Un sitio.')).toEqual({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Dev Atlas',
      url: `${SITE}/`,
      description: 'Un sitio.',
      inLanguage: 'es',
    });
  });
});

describe('conceptStructuredData', () => {
  const [breadcrumbs, resource] = conceptStructuredData(SITE, {
    title: 'Balanceo de carga',
    slug: 'balanceo-de-carga',
    description: 'Reparte peticiones.',
    area: { id: 'arq', name: 'Arquitectura' },
    level: 'Senior',
  });

  it('mirrors the visible breadcrumb', () => {
    expect(breadcrumbs).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Conceptos', item: `${SITE}/` },
        // The default area has the clean address, as the visible link does.
        { '@type': 'ListItem', position: 2, name: 'Arquitectura', item: `${SITE}/` },
        {
          '@type': 'ListItem',
          position: 3,
          name: 'Balanceo de carga',
          item: `${SITE}/conceptos/balanceo-de-carga/`,
        },
      ],
    });
  });

  it('points an area other than the default one at its filtered list', () => {
    const [trail] = conceptStructuredData(SITE, {
      title: 'Hash',
      slug: 'hash',
      description: 'Texto.',
      area: { id: 'sec', name: 'Seguridad' },
      level: 'Junior',
    });

    expect(trail).toHaveProperty('itemListElement.1.item', `${SITE}/?area=sec`);
  });

  it('describes the lesson with only what the content states', () => {
    expect(resource).toEqual({
      '@context': 'https://schema.org',
      '@type': 'LearningResource',
      name: 'Balanceo de carga',
      description: 'Reparte peticiones.',
      url: `${SITE}/conceptos/balanceo-de-carga/`,
      inLanguage: 'es',
      educationalLevel: 'Senior',
      about: 'Arquitectura',
      isAccessibleForFree: true,
    });
  });
});

describe('awsStructuredData', () => {
  const [breadcrumbs, resource] = awsStructuredData(SITE, {
    title: 'Concepto',
    slug: 'concepto',
    description: 'Texto.',
    domain: { id: 2, name: 'Seguridad' },
  });

  it('leads from the section through the domain to the concept', () => {
    expect(breadcrumbs).toHaveProperty(
      'itemListElement',
      [
        ['AWS Developer', `${SITE}/aws/`],
        ['Seguridad', `${SITE}/aws/#dominio-2`],
        ['Concepto', `${SITE}/aws/concepto/`],
      ].map(([name, item], index) => ({ '@type': 'ListItem', position: index + 1, name, item })),
    );
  });

  it('claims no level for the lesson', () => {
    expect(resource).not.toHaveProperty('educationalLevel');
  });

  it('describes the lesson by its domain', () => {
    expect(resource).toMatchObject({
      '@type': 'LearningResource',
      name: 'Concepto',
      url: `${SITE}/aws/concepto/`,
      about: 'Seguridad',
    });
  });
});

describe('buildSitemap', () => {
  const xml = buildSitemap(SITE, ['/', '/rutas', '/conceptos/a&b']);

  it('lists absolute canonical addresses', () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1])).toEqual([
      `${SITE}/`,
      `${SITE}/rutas/`,
      `${SITE}/conceptos/a&amp;b/`,
    ]);
  });

  it('claims no modification dates, which the content does not track', () => {
    expect(xml).not.toContain('lastmod');
  });

  it('knows the section pages worth indexing', () => {
    expect(INDEXABLE_SECTIONS).toEqual(['/', '/rutas', '/glosario', '/test', '/buscar']);
  });
});

describe('buildRobots', () => {
  it('allows everything, so crawlers can read noindex marks, and points at the sitemap', () => {
    expect(buildRobots(SITE)).toBe(
      `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`,
    );
  });
});
