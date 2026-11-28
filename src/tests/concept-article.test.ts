// The real concept page: every section from the content, wired to its behavior,
// and clean when a concept lacks optional fields.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import codeSource from '../components/concept/CodeSamples.astro?raw';
import exampleSource from '../components/concept/ExampleConfig.astro?raw';
import * as copyModule from '../lib/copy-button';
import { getDiagram } from '../lib/diagram/registry';
import * as sessionModule from '../lib/diagram/session';
import * as tabsModule from '../lib/tabs';
import ConceptPage, * as conceptRoute from '../pages/conceptos/[slug].astro';
import HomePage from '../pages/index.astro';
import { runComponentScript } from './component-script';
import { PLACEHOLDER_CONCEPT } from './concept-fixtures';
import { parseCss } from './css';
import { createPageRenderer } from './render';

vi.mock('astro:content', () => import('./content-collections.fakes'));

type Props = { concept: Record<string, any>; area: object; path: object[] };

const { getStaticPaths } = conceptRoute as unknown as {
  getStaticPaths: () => Promise<{ params: { slug: string }; props: Props }[]>;
};

type Render = Awaited<ReturnType<typeof createPageRenderer>>;
let render: Render;
let featured: Props;
let page: Awaited<ReturnType<Render>>;

const open = (props: Props, slug = props.concept.slug as string) =>
  render(ConceptPage, `/conceptos/${slug}`, { params: { slug }, props });

beforeAll(async () => {
  render = await createPageRenderer();
  featured = (await getStaticPaths()).find(
    (path) => path.params.slug === 'balanceo-de-carga',
  )!.props;
  page = await open(featured);
});

const all = (selector: string) => [...page.document.querySelectorAll(selector)];
const texts = (selector: string) =>
  all(selector).map((node) => node.textContent!.replace(/\s+/g, ' ').trim());
const island = (name: string) =>
  all('astro-island').find((node) => node.getAttribute('component-url')?.includes(name));

describe('featured concept page', () => {
  it('introduces the concept with breadcrumb, level and lead', () => {
    expect(texts('main h1')).toEqual(['Balanceo de carga']);
    expect(texts('nav[aria-label="Ruta de navegación"] li')).toEqual([
      'Conceptos',
      'Arquitectura',
      'Balanceo de carga',
    ]);
    expect(texts('[data-concept-meta]')).toEqual(['Senior Arquitectura · 5 pasos']);
    expect(texts('[data-lead]')).toEqual([featured.concept.lead]);
    expect(
      page.document.querySelector('meta[name="description"]')?.getAttribute('content'),
    ).toBe(featured.concept.lead);
    expect(page.document.documentElement.getAttribute('lang')).toBe('es');
  });

  it('shows every section in reading order', () => {
    expect(texts('main h2')).toEqual([
      'Algoritmo de reparto',
      'Guía paso a paso',
      'En la práctica',
      'Qué se espera de un senior',
      'Código real',
      'Comprueba lo aprendido',
      'Ruta de aprendizaje',
    ]);
    expect(texts('[data-senior] li')).toEqual(featured.concept.senior);
    expect(page.document.querySelector('[data-pending]')).toBeNull();
  });

  it.each([
    ['ConceptDiagram', 'load'],
    ['StepGuide', 'idle'],
    ['Quiz', 'visible'],
  ])('hydrates %s with client:%s', (name, directive) => {
    expect(island(name)?.getAttribute('client')).toBe(directive);
  });

  it('hydrates nothing else', () => {
    expect(all('astro-island')).toHaveLength(3);
  });

  it('links the learning path around the concept', () => {
    expect(
      all('[data-path] a').map((link) => [
        link.getAttribute('href'),
        link.querySelector('[data-relation]')?.textContent,
      ]),
    ).toEqual([
      ['/conceptos/http-peticion-y-respuesta', 'Antes'],
      ['/conceptos/cache', 'Antes'],
      ['/conceptos/circuit-breaker', 'Después'],
      ['/conceptos/multi-region-y-failover', 'Después'],
    ]);
  });

  it('offers one tab per language, each controlling its panel', () => {
    const tabs = all('[role="tab"]');

    expect(tabs.map((tab) => tab.textContent!.trim())).toEqual([
      'Java',
      'Node.js',
      'Python',
      'Go',
      'PHP',
    ]);
    expect(page.document.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe(
      'Lenguaje',
    );
    tabs.forEach((tab, index) => {
      const panel = page.document.getElementById(tab.getAttribute('aria-controls')!)!;

      expect(panel.getAttribute('role')).toBe('tabpanel');
      expect(panel.getAttribute('aria-labelledby')).toBe(tab.id);
      expect(panel.hasAttribute('hidden')).toBe(index > 0);
      expect(tab.getAttribute('aria-selected')).toBe(String(index === 0));
      expect(tab.getAttribute('tabindex')).toBe(index > 0 ? '-1' : '0');
    });
  });

  it('highlights the exact source of every language at build time', () => {
    const languages = ['java', 'node', 'python', 'go', 'php'];
    const panels = all('[role="tabpanel"]');

    languages.forEach((language, index) => {
      const { file, note, code } = featured.concept.code[language];
      const panel = panels[index]!;

      expect(panel.querySelector('pre code')?.textContent).toBe(code);
      expect(panel.querySelector('[data-file]')?.textContent?.trim()).toBe(file);
      expect(panel.querySelector('[data-note]')?.textContent?.trim()).toBe(note);
      expect(panel.querySelector('pre')?.getAttribute('tabindex')).toBe('0');
      expect(panel.querySelector('pre span[style]')?.getAttribute('style')).toContain(
        'var(--astro-code-',
      );
    });
  });

  it('wires tabs and copy buttons through the script of the code section', async () => {
    const fresh = await open(featured);
    const written: string[] = [];
    runComponentScript({
      html: fresh.html,
      name: 'CodeSamples',
      source: codeSource,
      imports: { '../../lib/tabs': tabsModule, '../../lib/copy-button': copyModule },
      globals: {
        document: fresh.document,
        navigator: {
          clipboard: {
            writeText: async (text: string) => {
              written.push(text);
            },
          },
        },
      },
    });
    const tabs = [...fresh.document.querySelectorAll('[role="tab"]')] as unknown as HTMLElement[];
    const panels = [...fresh.document.querySelectorAll('[role="tabpanel"]')];

    tabs[3]!.click();
    expect(panels.map((panel) => panel.hasAttribute('hidden'))).toEqual([
      true,
      true,
      true,
      false,
      true,
    ]);

    const copy = panels[3]!.querySelector('[data-copy]') as unknown as HTMLElement;
    expect(copy.textContent?.trim()).toBe('Copiar código');
    copy.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(written).toEqual([featured.concept.code.go.code]);
    expect(fresh.document.querySelector('[data-copy-status]')?.textContent).toBe('Código copiado');
  });

  it('switches the example with the algorithm of the diagram', async () => {
    const fresh = await open(featured);
    sessionModule.resetSessions();
    const shown = () =>
      [...fresh.document.querySelectorAll('[data-example]:not([hidden])')].map((node) =>
        node.getAttribute('data-example'),
      );
    expect(shown()).toEqual(['round-robin']);

    vi.stubGlobal('window', {});
    runComponentScript({
      html: fresh.html,
      name: 'ExampleConfig',
      source: exampleSource,
      imports: { '../../lib/diagram/session': sessionModule },
      globals: { document: fresh.document },
    });
    sessionModule.getDiagramEngine(getDiagram('load-balancer')).setAlgorithm('ip-hash');
    vi.unstubAllGlobals();

    expect(shown()).toEqual(['ip-hash']);
    sessionModule.resetSessions();
  });

  it('marks what cannot work without scripts', () => {
    expect(all('[role="tablist"][data-requires-js]')).toHaveLength(1);
    expect(all('[data-copy][data-requires-js]')).toHaveLength(5);
    expect(all('[data-quiz][data-requires-js]')).toHaveLength(1);
    expect(all('[data-code-panel]')).toHaveLength(5);
  });
});

describe('concept page without scripts', () => {
  it('hides dead controls and shows every text', () => {
    const style = /<noscript>\s*<style>([\s\S]*?)<\/style>\s*<\/noscript>/.exec(page.html)?.[1];
    const shownAs = (display: string) =>
      parseCss(style ?? '')
        .filter((rule) => rule.declarations.get('display') === `${display} !important`)
        .flatMap((rule) => rule.selectors);

    expect(shownAs('none')).toEqual(['[data-requires-js]']);
    expect(shownAs('flex')).toEqual(['[data-code-panel][hidden]']);
    expect(shownAs('block')).toEqual(['[data-example][hidden]']);
  });

  it('leaves no button of the content that would do nothing', () => {
    expect(all('main button').length).toBeGreaterThan(10);
    expect(
      all('main button')
        .filter((button) => !button.closest('[data-requires-js]'))
        .map((button) => button.textContent),
    ).toEqual([]);
  });

  it('offers the guide as plain text instead', () => {
    const fallback = /<noscript>\s*<ol[^>]*data-static-guide[\s\S]*?<\/noscript>/.exec(page.html)?.[0];

    for (const step of featured.concept.steps) {
      expect(fallback).toContain(step.title);
      expect(fallback).toContain(step.delta);
      expect(fallback).toContain(step.watch.slice(0, 20));
    }
  });
});

describe('home hero', () => {
  it('draws the overview diagram and hydrates it when the page is idle', async () => {
    const home = await render(HomePage, '/');
    const hero = [...home.document.querySelectorAll('astro-island')].find((node) =>
      node.getAttribute('component-url')?.includes('HeroDiagram'),
    );

    expect(hero?.getAttribute('client')).toBe('idle');
    expect(hero?.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe(
      getDiagram('load-balancer-overview').label,
    );
    // Its pause button cannot work without scripts.
    expect(hero?.querySelector('button')?.closest('[data-requires-js]')).toBeTruthy();
  });
});

describe('concept pages with missing fields', () => {
  const openPartial = (fields: string[]) => {
    const concept: Record<string, any> = { ...PLACEHOLDER_CONCEPT };
    for (const field of fields) concept[field] = featured.concept[field];

    return open({ concept, area: featured.area, path: fields.includes('path') ? featured.path : [] });
  };
  const headings = (target: Awaited<ReturnType<Render>>) =>
    [...target.document.querySelectorAll('main h2')].map((node) => node.textContent!.trim());

  it('keeps a plain placeholder without any content', async () => {
    const target = await openPartial([]);

    expect(target.document.querySelector('[data-pending]')?.textContent).toContain(
      'en construcción',
    );
    expect(headings(target)).toEqual([]);
    expect(target.document.querySelectorAll('astro-island')).toHaveLength(0);
  });

  it.each([
    [['quiz'], ['Comprueba lo aprendido']],
    [['code'], ['Código real']],
    [['senior'], ['Qué se espera de un senior']],
    [['steps'], ['Guía paso a paso']],
    [['examples'], ['En la práctica']],
    [['path'], ['Ruta de aprendizaje']],
    [['diagram'], []],
  ])('renders only what %j provides', async (fields, expected) => {
    const target = await openPartial(fields);

    expect(headings(target)).toEqual(expected);
    expect(target.document.querySelector('main h1')?.textContent?.trim()).toBe(
      PLACEHOLDER_CONCEPT.title,
    );
    expect(target.document.querySelector('main')?.textContent).not.toContain('undefined');
  });

  it('shows the guide as a plain list when there is no diagram to drive', async () => {
    const target = await openPartial(['steps']);

    expect(target.document.querySelectorAll('[data-static-guide] li')).toHaveLength(5);
    expect(target.document.querySelectorAll('astro-island')).toHaveLength(0);
  });
});

describe('concept page rendering cost', () => {
  it('leaves the highlighted code out of layout until it comes near the screen', () => {
    const style = /<style>([\s\S]*?)<\/style>/.exec(codeSource)![1]!;
    const rule = parseCss(style).find(
      ({ selectors, declarations }) =>
        selectors.includes('.samples') && declarations.has('content-visibility'),
    );

    expect(rule?.declarations.get('content-visibility')).toBe('auto');
    // A remembered size keeps the scrollbar steady once the section was seen.
    expect(rule?.declarations.get('contain-intrinsic-size')).toMatch(/^auto \d+px$/);
  });
});
