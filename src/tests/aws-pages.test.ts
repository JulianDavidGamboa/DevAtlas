// The real AWS pages, rendered with no AWS concept and then with synthetic ones.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { AWS_EXAM } from '../lib/aws-exam';
import { getDiagram } from '../lib/diagram/registry';
import * as conceptRoute from '../pages/aws/[slug].astro';
import AwsConceptPage from '../pages/aws/[slug].astro';
import AwsPage from '../pages/aws/index.astro';
import SearchPage from '../pages/buscar.astro';
import HomePage from '../pages/index.astro';
import RoutesPage from '../pages/rutas.astro';
import { GET as getSearchIndex } from '../pages/search-index.json';
import { GET as getSitemap } from '../pages/sitemap.xml';
import { awsCollection } from './aws-collections.fakes';
import { awsEntry, awsFrontmatter, diagramContent } from './aws-fixtures';
import { PLACEHOLDER_CONCEPT, QUIZ_ONLY_CONCEPT } from './concept-fixtures';
import { createPageRenderer } from './render';
import { awsConceptSchema } from '../lib/content-schema';

vi.mock('astro:content', () => import('./aws-collections.fakes'));

type Render = Awaited<ReturnType<typeof createPageRenderer>>;
type Page = Awaited<ReturnType<Render>>;
type StaticPath = { params: { slug: string }; props: Record<string, unknown> };

const { getStaticPaths } = conceptRoute as unknown as {
  getStaticPaths: () => Promise<StaticPath[]>;
};

const SITE = import.meta.env.SITE!.replace(/\/$/, '');
const TOTAL_SKILLS = AWS_EXAM.domains
  .flatMap((domain) => domain.tasks)
  .reduce((count, task) => count + task.skills.length, 0);
const [firstDomain] = AWS_EXAM.domains;

const diagram = getDiagram('load-balancer');
const sample = (file: string) => ({ file, note: `Nota de ${file}`, code: `// ${file}\n` });
const FULL = awsEntry('aws-completo', {
  skills: ['1.3.4', '2.1.1'],
  buildsOn: [QUIZ_ONLY_CONCEPT.slug, PLACEHOLDER_CONCEPT.slug],
  diagram: diagram.id,
  algorithms: diagram.algorithms.map((algorithm) => algorithm.id),
  steps: diagram.steps.map((_step, index) => ({
    title: `Paso ${index + 1}`,
    text: 'Texto',
    watch: 'Observa',
    delta: 'Cambia',
  })),
  code: { node: sample('main.mjs'), python: sample('main.py') },
  examplesIntro: 'Qué hace el SDK por ti.',
  examples: [{ lang: 'ini', code: 'max_attempts = 3' }],
  path: ['aws-completo', 'aws-segundo'],
});
const SECOND = awsEntry('aws-segundo', { skills: ['2.1.1'] });
const STUB = {
  id: 'aws-vacio',
  data: awsConceptSchema.parse(awsFrontmatter('aws-vacio')),
};

let render: Render;

beforeAll(async () => {
  render = await createPageRenderer();
});

const all = (page: Page, selector: string) => [...page.document.querySelectorAll(selector)];
const texts = (page: Page, selector: string) =>
  all(page, selector).map((node) => node.textContent!.replace(/\s+/g, ' ').trim());
const meta = (page: Page, key: string) =>
  page.document.querySelector(`head meta[name="${key}"]`)?.getAttribute('content') ?? undefined;
const canonical = (page: Page) =>
  page.document.querySelector('head link[rel="canonical"]')?.getAttribute('href') ?? undefined;
const island = (page: Page, name: string) =>
  all(page, 'astro-island').find((node) => node.getAttribute('component-url')?.includes(name));

/** Every link that leaves the site opens a new tab and announces it. */
function expectNewTab(page: Page) {
  const external = all(page, 'main a[href^="https://"]');

  expect(external.length).toBeGreaterThan(0);
  for (const link of external) {
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.textContent).toContain('(se abre en una pestaña nueva)');
  }
}

async function sitemap() {
  const response = await getSitemap({} as never);

  return [...(await response.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]!);
}

async function searchIndex() {
  const response = await getSearchIndex({} as never);

  return (await response.json()) as { href: string; area: string; kind: string }[];
}

describe.each([
  ['no AWS concept', []],
  ['only unwritten AWS concepts', [STUB]],
])('the section with %s', (_case, entries) => {
  let page: Page;

  beforeAll(async () => {
    awsCollection.entries = entries;
    page = await render(AwsPage, '/aws');
  });

  it('generates no concept page', async () => {
    awsCollection.entries = entries;

    expect(await getStaticPaths()).toEqual([]);
  });

  it('presents the exam: domains, weights and zero coverage', () => {
    expect(page.document.title).toBe('AWS Developer — Dev Atlas');
    expect(texts(page, 'main h1')).toEqual(['AWS Developer']);
    expect(texts(page, '[data-coverage]')).toEqual([`Habilidades cubiertas: 0 de ${TOTAL_SKILLS}`]);
    expect(texts(page, 'main section[id^="dominio-"] h2')).toEqual(
      AWS_EXAM.domains.map((domain) => domain.name),
    );
    for (const domain of AWS_EXAM.domains) {
      expect(texts(page, `#dominio-${domain.id}`)[0]).toContain(`${domain.weight} % del examen`);
    }
    expect(all(page, '[data-empty]')).toHaveLength(1);
    expect(all(page, '[data-concept-item]')).toEqual([]);
  });

  it('states what it does not replace and who it is not', () => {
    const text = texts(page, 'main')[0]!;

    expect(text).toContain('no sustituye la práctica');
    expect(text).toContain('Sitio no afiliado ni respaldado por AWS.');
    expect(page.document.querySelector(`main a[href="${AWS_EXAM.guideUrl}"]`)).toBeTruthy();
    // No logo of anyone.
    expect(all(page, 'img')).toEqual([]);
  });

  it('opens the official guide in a new tab, and says so', () => {
    expectNewTab(page);
  });

  it('stays out of search engines and the sitemap', async () => {
    awsCollection.entries = entries;

    expect(meta(page, 'robots')).toBe('noindex, follow');
    expect(canonical(page)).toBeUndefined();
    expect((await sitemap()).filter((address) => address.includes('/aws'))).toEqual([]);
  });

  it('adds nothing to the search', async () => {
    awsCollection.entries = entries;

    expect((await searchIndex()).filter((entry) => entry.href.startsWith('/aws'))).toEqual([]);
  });

  it('hydrates on load and hides its controls without scripting', () => {
    expect(island(page, 'AwsExplorer')?.getAttribute('client')).toBe('load');
    expect(page.html).toMatch(/<noscript>\s*<style>\s*\[data-requires-js\]/);
  });
});

describe('the section with published concepts', () => {
  let section: Page;
  let full: Page;
  let paths: StaticPath[];

  const use = () => {
    awsCollection.entries = [FULL, SECOND, STUB];
  };

  beforeAll(async () => {
    use();
    section = await render(AwsPage, '/aws');
    paths = await getStaticPaths();
    const path = paths.find((candidate) => candidate.params.slug === 'aws-completo')!;
    full = await render(AwsConceptPage, '/aws/aws-completo', {
      params: path.params,
      props: path.props,
    });
  });

  it('generates one page per published concept', () => {
    expect(paths.map((path) => path.params.slug).sort()).toEqual(['aws-completo', 'aws-segundo']);
  });

  it('lists them and becomes indexable', async () => {
    use();

    expect(
      all(section, '[data-concept-item] a').map((link) => link.getAttribute('href')),
    ).toEqual(['/aws/aws-completo', '/aws/aws-segundo']);
    expect(texts(section, '[data-coverage]')).toEqual([
      `Habilidades cubiertas: 2 de ${TOTAL_SKILLS}`,
    ]);
    expect(meta(section, 'robots')).toBeUndefined();
    expect(canonical(section)).toBe(`${SITE}/aws/`);
    expect((await sitemap()).filter((address) => address.includes('/aws'))).toEqual([
      `${SITE}/aws/`,
      `${SITE}/aws/aws-completo/`,
      `${SITE}/aws/aws-segundo/`,
    ]);
  });

  it('shows no seniority level anywhere', () => {
    const levels = /\b(Trainee|Junior|Semisenior|Senior|Master)\b/;

    expect(all(section, '[data-concept-item]')).toHaveLength(2);
    for (const node of all(section, '[data-concept-item]')) {
      expect(node.textContent).not.toMatch(levels);
      expect(node.querySelector('a')!.getAttribute('style')).toContain('var(--color-accent)');
    }
    expect(texts(full, '[data-concept-meta]')[0]).not.toMatch(levels);
    expect(texts(full, '[data-path]')[0]).not.toMatch(levels);
    expect(full.html).not.toContain('--color-level-undefined');
    expect(section.html).not.toContain('--color-level-undefined');
    for (const script of all(full, 'script[type="application/ld+json"]')) {
      expect(script.textContent).not.toContain('educationalLevel');
    }
  });

  it('introduces a concept under its primary domain', () => {
    expect(texts(full, 'main h1')).toEqual([FULL.data.title]);
    expect(full.document.title).toBe(`${FULL.data.title} — Dev Atlas`);
    expect(texts(full, 'nav[aria-label="Ruta de navegación"] li')).toEqual([
      'AWS Developer',
      firstDomain!.name,
      FULL.data.title,
    ]);
    expect(
      all(full, 'nav[aria-label="Ruta de navegación"] a').map((link) => link.getAttribute('href')),
    ).toEqual(['/aws', '/aws#dominio-1']);
    expect(texts(full, '[data-concept-meta]')).toEqual([
      `Dominio 1 · ${diagram.steps.length} pasos`,
    ]);
  });

  it('opens every source in a new tab, and keeps its own links in the same one', () => {
    expectNewTab(full);
    expect(all(full, 'a[href^="/"][target]')).toEqual([]);
  });

  it('reuses every section of a concept page, and adds the sources', () => {
    expect(texts(full, 'main h2')).toEqual([
      'Algoritmo de reparto',
      'Guía paso a paso',
      'En la práctica',
      'Código real',
      'Comprueba lo aprendido',
      'Ruta de aprendizaje',
      'Fuentes',
    ]);
    expect(texts(full, '[role="tab"]')).toEqual(['Node.js', 'Python']);
    expect(island(full, 'ConceptDiagram')?.getAttribute('client')).toBe('load');
    expect(island(full, 'Quiz')?.getAttribute('props')).toContain('/aws#dominio-1');
    expect(
      all(full, '[data-path] a').map((link) => link.getAttribute('href')),
    ).toEqual(['/aws/aws-segundo']);
  });

  it('links the generic concepts it builds on that have something to read', () => {
    expect(texts(full, '[data-builds-on]')).toEqual([`Base: ${QUIZ_ONLY_CONCEPT.title}`]);
    expect(
      all(full, '[data-builds-on] a').map((link) => link.getAttribute('href')),
    ).toEqual([`/conceptos/${QUIZ_ONLY_CONCEPT.slug}`]);
  });

  it('shows where the claims come from, with the disclaimer', () => {
    const [source] = FULL.data.sources;
    const link = full.document.querySelector('[data-sources] a');

    expect(link?.getAttribute('href')).toBe(source!.url);
    expect(texts(full, '[data-sources] a')).toEqual([
      `${source!.title} (se abre en una pestaña nueva)`,
    ]);
    expect(texts(full, '[data-sources] li')).toEqual([
      `${source!.title} (se abre en una pestaña nueva) Consultada el 1 de diciembre de 2026`,
    ]);
    expect(texts(full, '[data-sources]')[0]).toContain('Sitio no afiliado ni respaldado por AWS.');
  });

  it('describes itself to search engines as its page reads', () => {
    const data = all(full, 'script[type="application/ld+json"]').map((script) =>
      JSON.parse(script.textContent!),
    );

    expect(data.map((item) => item['@type'])).toEqual(['BreadcrumbList', 'LearningResource']);
    expect(data[0].itemListElement.map((item: { name: string }) => item.name)).toEqual(
      texts(full, 'main nav[aria-label="Ruta de navegación"] li'),
    );
    expect(canonical(full)).toBe(`${SITE}/aws/aws-completo/`);
    expect(meta(full, 'robots')).toBeUndefined();
  });

  it('marks the AWS section in the header', () => {
    expect(
      all(full, '.site-header [aria-current]').map((link) => link.getAttribute('href')),
    ).toEqual(['/aws']);
  });

  it('adds them to the search, inside the concepts', async () => {
    use();
    const found = (await searchIndex()).filter((entry) => entry.href.startsWith('/aws'));
    for (const entry of found) expect(entry).not.toHaveProperty('level');
    const page = await render(SearchPage, '/buscar');

    expect(found.map((entry) => [entry.href, entry.kind, entry.area])).toEqual([
      ['/aws/aws-completo', 'concept', 'AWS Developer Servicio de prueba'],
      ['/aws/aws-segundo', 'concept', 'AWS Developer Servicio de prueba'],
    ]);
    // The list for visitors without scripting.
    expect(page.html).toContain('href="/aws/aws-completo"');
  });

  it('keeps them out of the home page and the routes', async () => {
    use();
    for (const [component, path] of [
      [HomePage, '/'],
      [RoutesPage, '/rutas'],
    ] as const) {
      const page = await render(component, path);

      expect(page.html, path).not.toContain('/aws/aws-completo');
      expect(page.html, path).not.toContain(FULL.data.title);
    }
  });

  it('stops the build when an AWS slug repeats a generic one', async () => {
    awsCollection.entries = [awsEntry(QUIZ_ONLY_CONCEPT.slug)];

    await expect(getStaticPaths()).rejects.toThrow(QUIZ_ONLY_CONCEPT.slug);
  });
});

describe('the introduction of the configuration examples', () => {
  it('comes before the examples', async () => {
    awsCollection.entries = [FULL, SECOND];
    const path = (await getStaticPaths()).find(({ params }) => params.slug === 'aws-completo')!;
    const page = await render(AwsConceptPage, '/aws/aws-completo', {
      params: path.params,
      props: path.props,
    });

    expect(texts(page, '[data-examples] > h2 + p')).toEqual(['Qué hace el SDK por ti.']);
  });
});

describe('the examples of a page as built', () => {
  it('show the strategy that the first step fixes', async () => {
    awsCollection.entries = [
      awsEntry('aws-llamadas', {
        ...diagramContent('retry-and-degradation'),
        examples: ['immediate', 'backoff', 'jitter'].map((algorithm) => ({
          algorithm,
          lang: 'python',
          code: algorithm,
        })),
      }),
    ];
    const [path] = await getStaticPaths();
    const page = await render(AwsConceptPage, '/aws/aws-llamadas', {
      params: path!.params,
      props: path!.props,
    });

    expect(texts(page, '[data-example]:not([hidden])')).toEqual(['immediate']);
  });
});
