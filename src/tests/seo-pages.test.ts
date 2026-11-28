// What search engines and social networks receive: every page is rendered for
// real, with the content files of the project.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { hasConceptContent } from '../lib/concept-content';
import { loadAwsCatalog } from '../lib/load-catalog';
import NotFoundPage from '../pages/404.astro';
import * as awsConceptRoute from '../pages/aws/[slug].astro';
import AwsConceptPage from '../pages/aws/[slug].astro';
import AwsPage from '../pages/aws/index.astro';
import SearchPage from '../pages/buscar.astro';
import ConceptPage from '../pages/conceptos/[slug].astro';
import * as conceptRoute from '../pages/conceptos/[slug].astro';
import GlossaryPage from '../pages/glosario.astro';
import HomePage from '../pages/index.astro';
import { GET as getRobots } from '../pages/robots.txt';
import RoutesPage from '../pages/rutas.astro';
import { GET as getSitemap } from '../pages/sitemap.xml';
import TestPage from '../pages/test.astro';
import { PATH_ONLY_CONCEPT, PLACEHOLDER_CONCEPT, QUIZ_ONLY_CONCEPT } from './concept-fixtures';
import { CONCEPT_IDS, getCollection } from './placeholder-collections.fakes';
import { createPageRenderer } from './render';

vi.mock('astro:content', () => import('./placeholder-collections.fakes'));

const SITE = import.meta.env.SITE!;
const PLACEHOLDER_PATH = `/conceptos/${PLACEHOLDER_CONCEPT.slug}`;
const PARTIAL_CONCEPTS = [
  ['a quiz', `/conceptos/${QUIZ_ONLY_CONCEPT.slug}`],
  ['a learning path', `/conceptos/${PATH_ONLY_CONCEPT.slug}`],
] as const;

type Render = Awaited<ReturnType<typeof createPageRenderer>>;
type Page = Awaited<ReturnType<Render>>;
type StaticPath = { params: { slug: string }; props: Record<string, unknown> };

const { getStaticPaths } = conceptRoute as unknown as {
  getStaticPaths: () => Promise<StaticPath[]>;
};

const awsPaths = (awsConceptRoute as unknown as { getStaticPaths: () => Promise<StaticPath[]> })
  .getStaticPaths;
/** Pages that show a concept. */
const isConcept = (path: string) =>
  path.startsWith('/conceptos/') || path.startsWith('/aws/');

const SECTIONS = [
  ['/', HomePage],
  ['/rutas', RoutesPage],
  ['/glosario', GlossaryPage],
  ['/test', TestPage],
  ['/buscar', SearchPage],
  ['/aws', AwsPage],
] as const;

const pages = new Map<string, Page>();
const published = new Set<string>();
let notFound: Page;
let sitemap: string[];

const canonicalOf = (path: string) => `${SITE.replace(/\/$/, '')}${path === '/' ? '/' : `${path}/`}`;

beforeAll(async () => {
  const render = await createPageRenderer();
  for (const [path, component] of SECTIONS) pages.set(path, await render(component, path));
  for (const { params, props } of await getStaticPaths()) {
    const path = `/conceptos/${params.slug}`;
    pages.set(path, await render(ConceptPage, path, { params, props }));
  }
  for (const { params, props } of await awsPaths()) {
    const path = `/aws/${params.slug}`;
    pages.set(path, await render(AwsConceptPage, path, { params, props }));
    published.add(path);
  }
  // The AWS section is worth indexing once it has a concept.
  if ((await loadAwsCatalog()).pages.length > 0) published.add('/aws');
  for (const { data } of await getCollection('concepts')) {
    const concept = data as Parameters<typeof hasConceptContent>[0];
    if (hasConceptContent(concept)) published.add(`/conceptos/${concept.slug}`);
  }
  notFound = await render(NotFoundPage, '/404');
  const response = await getSitemap({} as Parameters<typeof getSitemap>[0]);
  sitemap = [...(await response.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]!);
}, 120_000);

const meta = (page: Page, key: string) => {
  const found = [
    ...page.document.querySelectorAll(`head meta[name="${key}"], head meta[property="${key}"]`),
  ];
  expect(found.length, `${key} must appear at most once`).toBeLessThanOrEqual(1);

  return found[0]?.getAttribute('content') ?? undefined;
};

const canonicals = (page: Page) =>
  [...page.document.querySelectorAll('head link[rel="canonical"]')].map((link) =>
    link.getAttribute('href'),
  );

const structuredData = (page: Page) =>
  [...page.document.querySelectorAll('script[type="application/ld+json"]')].map((script) =>
    JSON.parse(script.textContent ?? ''),
  );

const isIndexed = (path: string) =>
  (!isConcept(path) && path !== '/aws') || published.has(path);

describe('every page', () => {
  it('covers the sections and one page per concept', async () => {
    expect(pages.size).toBe(SECTIONS.length + CONCEPT_IDS.length + (await awsPaths()).length);
  });

  it('has a title and a description that no other page has', () => {
    const all = [...pages.values(), notFound];
    const titles = all.map((page) => page.document.title);
    const descriptions = all.map((page) => meta(page, 'description'));

    expect(titles.every(Boolean)).toBe(true);
    expect(descriptions.every(Boolean)).toBe(true);
    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  it('declares its language', () => {
    for (const page of [...pages.values(), notFound]) {
      expect(page.document.documentElement.getAttribute('lang')).toBe('es');
    }
  });

  it('carries the social card tags that match the page', () => {
    for (const [path, page] of pages) {
      const image = `${SITE.replace(/\/$/, '')}/og-image.png`;

      expect(meta(page, 'og:title'), path).toBe(page.document.title);
      expect(meta(page, 'og:description'), path).toBe(meta(page, 'description'));
      // The address goes with the canonical one: pages kept out of indexes have none.
      expect(meta(page, 'og:url'), path).toBe(isIndexed(path) ? canonicalOf(path) : undefined);
      expect(meta(page, 'og:site_name'), path).toBe('Dev Atlas');
      expect(meta(page, 'og:locale'), path).toBe('es_ES');
      expect(meta(page, 'og:type'), path).toBe(isConcept(path) ? 'article' : 'website');
      expect(meta(page, 'og:image'), path).toBe(image);
      expect(meta(page, 'og:image:width'), path).toBe('1200');
      expect(meta(page, 'og:image:height'), path).toBe('630');
      expect(meta(page, 'og:image:alt'), path).toBeTruthy();
      expect(meta(page, 'twitter:card'), path).toBe('summary_large_image');
      expect(meta(page, 'twitter:title'), path).toBe(page.document.title);
      expect(meta(page, 'twitter:description'), path).toBe(meta(page, 'description'));
      expect(meta(page, 'twitter:image'), path).toBe(image);
      expect(meta(page, 'twitter:image:alt'), path).toBe(meta(page, 'og:image:alt'));
    }
  });

  it('is either indexable with a canonical address, or marked noindex without one', () => {
    for (const [path, page] of pages) {
      if (isIndexed(path)) {
        expect(meta(page, 'robots'), path).toBeUndefined();
        expect(canonicals(page), path).toEqual([canonicalOf(path)]);
      } else {
        expect(meta(page, 'robots'), path).toBe('noindex, follow');
        expect(canonicals(page), path).toEqual([]);
      }
    }
  });
});

// Most concepts have no diagram yet, so what search engines and link previews
// show about the site must not promise animations. Visible copy follows the
// design and is not checked here; a concept may describe its own diagram.
describe('copy for search engines and link previews', () => {
  const PROMISE = /animad|animaci|animar|diagrama/i;
  const KEYS = [
    'description',
    'og:title',
    'og:description',
    'og:image:alt',
    'twitter:title',
    'twitter:description',
    'twitter:image:alt',
  ];

  it.each([...SECTIONS.map(([path]) => path), '/404'])(
    'promises no animated diagrams on %s',
    (path) => {
      const page = path === '/404' ? notFound : pages.get(path)!;
      const texts = [
        page.document.title,
        ...KEYS.map((key) => meta(page, key) ?? ''),
        ...structuredData(page).map((data) => JSON.stringify(data)),
      ];

      expect(texts.filter((text) => PROMISE.test(text))).toEqual([]);
    },
  );
});

describe('placeholder concepts', () => {
  it('keeps the finished concept indexable', () => {
    expect([...published]).toContain('/conceptos/balanceo-de-carga');
  });

  it('keeps an empty concept out of search engines and the sitemap', () => {
    const page = pages.get(PLACEHOLDER_PATH)!;

    expect(page.document.querySelector('[data-pending]')).toBeTruthy();
    expect(meta(page, 'robots')).toBe('noindex, follow');
    expect(canonicals(page)).toEqual([]);
    expect(sitemap).not.toContain(canonicalOf(PLACEHOLDER_PATH));
  });

  it('decides with the same rule the visitor sees', () => {
    for (const [path, page] of pages) {
      if (!path.startsWith('/conceptos/')) continue;

      expect(Boolean(page.document.querySelector('[data-pending]')), path).toBe(
        !published.has(path),
      );
    }
  });
});

// Any content is enough to be indexed; a diagram is not required.
describe.each(PARTIAL_CONCEPTS)('a concept with only %s', (_content, path) => {
  it('is shown as an indexable page', () => {
    const page = pages.get(path)!;

    expect(page.document.querySelector('[data-pending]')).toBeNull();
    expect(meta(page, 'robots')).toBeUndefined();
    expect(canonicals(page)).toEqual([canonicalOf(path)]);
  });

  it('is listed in the sitemap', () => {
    expect(sitemap).toContain(canonicalOf(path));
  });
});

describe('sitemap', () => {
  it('lists exactly the indexable pages, by their canonical address', () => {
    const expected = [...pages.keys()].filter(isIndexed).map(canonicalOf);

    expect([...sitemap].sort()).toEqual(expected.sort());
  });

  it('includes every page file of the project that can be indexed', () => {
    const files = Object.keys(import.meta.glob('../pages/{*,*/index}.astro'))
      .map((file) => file.replace('../pages/', '').replace(/\.astro$/, ''))
      .filter((name) => name !== '404')
      .map((name) => `/${name.replace(/(^|\/)index$/, '')}`);

    expect(SECTIONS.map(([path]) => path).sort()).toEqual(files.sort());
  });

  it('is served as XML', async () => {
    const response = await getSitemap({} as Parameters<typeof getSitemap>[0]);

    expect(response.headers.get('content-type')).toContain('application/xml');
  });
});

describe('robots.txt', () => {
  it('points crawlers at the sitemap of the configured site', async () => {
    const response = await getRobots({} as Parameters<typeof getRobots>[0]);
    const text = await response.text();

    expect(response.headers.get('content-type')).toContain('text/plain');
    expect(text).toContain(`Sitemap: ${SITE.replace(/\/$/, '')}/sitemap.xml`);
    expect(text).not.toContain('Disallow');
  });
});

describe('structured data', () => {
  it('describes the website on the home page', () => {
    const [data, ...rest] = structuredData(pages.get('/')!);

    expect(rest).toEqual([]);
    expect(data['@type']).toBe('WebSite');
    expect(data.description).toBe(meta(pages.get('/')!, 'description'));
  });

  it('describes a finished concept with its breadcrumb', () => {
    const page = pages.get('/conceptos/balanceo-de-carga')!;
    const data = structuredData(page);

    expect(data.map((item) => item['@type'])).toEqual(['BreadcrumbList', 'LearningResource']);
    const visible = [...page.document.querySelectorAll('main nav ol li')].map((item) =>
      item.textContent?.trim(),
    );
    expect(data[0].itemListElement.map((item: { name: string }) => item.name)).toEqual(visible);
    expect(data[1].description).toBe(meta(page, 'description'));
  });

  it('claims nothing about empty or other pages', () => {
    for (const path of [PLACEHOLDER_PATH, '/rutas', '/glosario', '/test', '/buscar']) {
      expect(structuredData(pages.get(path)!), path).toEqual([]);
    }
    expect(structuredData(notFound)).toEqual([]);
  });
});

describe('not found page', () => {
  it('says so in Spanish and stays out of indexes', () => {
    expect(notFound.document.title).toBe('Página no encontrada — Dev Atlas');
    expect(notFound.document.querySelector('main h1')?.textContent?.trim()).toBe(
      'Esta página no existe.',
    );
    expect(meta(notFound, 'robots')).toBe('noindex, follow');
    expect(canonicals(notFound)).toEqual([]);
    expect(meta(notFound, 'og:url')).toBeUndefined();
  });

  it('offers real ways forward', () => {
    const links = [...notFound.document.querySelectorAll('main a')].map((link) =>
      link.getAttribute('href'),
    );

    expect(links).toEqual(['/', '/rutas', '/glosario', '/buscar']);
  });

  it('needs no script', () => {
    expect(notFound.document.querySelector('main astro-island, main button')).toBeNull();
  });
});
