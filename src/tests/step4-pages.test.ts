// Wiring of the real routes, glossary, level test and search pages: islands and
// their directives, the fallbacks without scripting and the search shortcut.
import { Window } from 'happy-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import glossarySeed from '../../seed/glossary.json';
import launcherSource from '../components/search/SearchLauncher.astro?raw';
import BaseLayout from '../layouts/BaseLayout.astro';
import { loadAwsCatalog, loadGlossary } from '../lib/load-catalog';
import * as launcherModule from '../lib/search-launcher';
import SearchPage from '../pages/buscar.astro';
import ConceptPage from '../pages/conceptos/[slug].astro';
import * as conceptRoute from '../pages/conceptos/[slug].astro';
import GlossaryPage from '../pages/glosario.astro';
import RoutesPage from '../pages/rutas.astro';
import { GET as getSearchIndex } from '../pages/search-index.json';
import TestPage from '../pages/test.astro';
import filtersPendingSource from '../scripts/filters-pending.js?raw';
import { runComponentScript } from './component-script';
import { CONCEPT_IDS } from './content-collections.fakes';
import { parseCss } from './css';
import { createPageRenderer } from './render';

vi.mock('astro:content', () => import('./content-collections.fakes'));

type Render = Awaited<ReturnType<typeof createPageRenderer>>;
type Page = Awaited<ReturnType<Render>>;

let render: Render;
let routes: Page;
let glossary: Page;
let test: Page;
let search: Page;

beforeAll(async () => {
  render = await createPageRenderer();
  routes = await render(RoutesPage, '/rutas');
  glossary = await render(GlossaryPage, '/glosario');
  test = await render(TestPage, '/test');
  search = await render(SearchPage, '/buscar');
});

const all = (page: Page, selector: string) => [...page.document.querySelectorAll(selector)];

const island = (page: Page, component: string) =>
  all(page, 'astro-island').find((node) =>
    node.getAttribute('component-url')?.includes(component),
  );

/** Selectors that the fallback without scripting gives the display value. */
const shownWithoutScript = (page: Page, display: string) =>
  [...page.html.matchAll(/<noscript>\s*<style>([\s\S]*?)<\/style>\s*<\/noscript>/g)]
    .flatMap((match) => parseCss(match[1]!))
    .filter((rule) => rule.declarations.get('display') === `${display} !important`)
    .flatMap((rule) => rule.selectors);

/** Markup of the noscript blocks of the body, parsed as visitors would see it. */
function noscriptContent(page: Page) {
  const body = page.html.slice(page.html.indexOf('<body'));
  const window = new Window();
  window.document.body.innerHTML = [...body.matchAll(/<noscript>([\s\S]*?)<\/noscript>/g)]
    .map((match) => match[1])
    .join('');

  return window.document.body;
}

/**
 * Without scripting the query string is ignored, so a link reaches its route
 * only through the anchor of a section that the routes page really has.
 */
function expectRouteAnchors(hrefs: (string | null)[]) {
  const links = hrefs.filter((href) => href?.startsWith('/rutas'));

  expect(links).toEqual(
    ['trainee', 'junior', 'semisenior', 'senior', 'master'].map(
      (level) => `/rutas#ruta-${level}`,
    ),
  );
  for (const href of links) {
    const target = routes.document.querySelector(href!.slice('/rutas'.length));
    expect(target?.hasAttribute('data-route-panel')).toBe(true);
  }
}

describe.each([
  ['routes', () => routes, 'RouteExplorer', 'Qué estudiar, en qué orden.', 'Rutas por nivel'],
  ['glossary', () => glossary, 'GlossaryExplorer', 'Los términos, en una frase.', 'Glosario'],
  ['level test', () => test, 'LevelTest', '¿Por dónde empiezo?', 'Test de nivel'],
  ['search', () => search, 'SearchPalette', 'Buscar en Dev Atlas', 'Buscar'],
])('%s page', (_name, page, component, title, documentTitle) => {
  it('has its own title and one heading', () => {
    expect(page().document.title).toBe(`${documentTitle} — Dev Atlas`);
    expect(all(page(), 'main h1').filter((node) => !node.closest('noscript'))).toHaveLength(1);
    expect(page().document.querySelector('main h1')?.textContent?.trim()).toBe(title);
    expect(page().document.querySelector('[data-pending]')).toBeNull();
    expect(page().html).not.toContain('en construcción');
  });

  it('hydrates its interactive part as soon as the page loads', () => {
    expect(island(page(), component)?.getAttribute('client')).toBe('load');
  });

  it('hides the controls that need scripting', () => {
    expect(shownWithoutScript(page(), 'none')).toContain('[data-requires-js]');
  });
});

describe('routes page without scripting', () => {
  it('shows every route with all of its concepts', () => {
    expect(shownWithoutScript(routes, 'flex')).toContain('[data-route-panel][hidden]');
    expect(all(routes, '[data-route-panel]')).toHaveLength(5);
    const links = new Set(
      all(routes, '[data-route-panel] a[href^="/conceptos/"]').map((node) =>
        node.getAttribute('href'),
      ),
    );
    expect(links.size).toBe(CONCEPT_IDS.length);
  });

  it('leaves no dead control in sight', () => {
    const controls = all(routes, 'main button, main input, main [role="progressbar"]');

    expect(controls.length).toBeGreaterThan(CONCEPT_IDS.length);
    expect(controls.filter((node) => !node.closest('[data-requires-js]'))).toEqual([]);
  });

  it('offers a way to jump between routes', () => {
    const targets = [...noscriptContent(routes).querySelectorAll('a[href^="#ruta-"]')].map(
      (node) => node.getAttribute('href')!,
    );

    expect(targets).toHaveLength(5);
    for (const target of targets) {
      expect(routes.document.querySelector(target)).toBeTruthy();
    }
  });

  it('links the level test', () => {
    expect(routes.document.querySelector('main a[href="/test"]')).toBeTruthy();
  });

  it('hides the default route while another one is about to be shown', () => {
    const inline = [...routes.document.head.querySelectorAll('script')].map((s) => s.textContent);

    expect(inline).toContain(filtersPendingSource);
  });
});

describe('glossary page without scripting', () => {
  it('lists all the terms with their concepts', async () => {
    const terms = await loadGlossary();
    const names = all(glossary, '[data-term] [data-term-name]').map((node) => node.textContent);

    expect(all(glossary, '[data-term]')).toHaveLength(terms.length);
    expect(names).toEqual(expect.arrayContaining(glossarySeed.map((term) => term.term)));
    expect(
      all(glossary, '[data-term] a[href="/conceptos/balanceo-de-carga"]').length,
    ).toBeGreaterThanOrEqual(2);
    expect(glossary.document.querySelector('#termino-api')?.textContent).toBe('API');
  });

  it('leaves no dead control in sight, and keeps the index', () => {
    const controls = all(glossary, 'main button, main input');

    expect(controls.length).toBeGreaterThan(10);
    expect(controls.filter((node) => !node.closest('[data-requires-js]'))).toEqual([]);
    const index = glossary.document.querySelector('nav[aria-label="Índice alfabético"]');
    expect(index?.closest('[data-requires-js]')).toBeNull();
  });
});

describe('level test page without scripting', () => {
  it('hides the instructions of the test that cannot be taken', () => {
    expect(test.document.querySelector('main li')?.closest('[data-requires-js]')).toBeTruthy();
  });

  it('explains why the test is missing and links every route', () => {
    const fallback = noscriptContent(test);

    expect(fallback.textContent).toContain('El test necesita JavaScript');
    expectRouteAnchors(
      [...fallback.querySelectorAll('a')].map((node) => node.getAttribute('href')),
    );
    const controls = all(test, 'main button');
    expect(controls.length).toBeGreaterThan(0);
    expect(controls.filter((node) => !node.closest('[data-requires-js]'))).toEqual([]);
  });
});

describe('search page', () => {
  it('marks its search so the shortcut focuses it', () => {
    expect(search.document.querySelector('[data-search-page] input')).toBeTruthy();
    expect(search.document.querySelector('[data-search-page]')?.closest('[data-requires-js]'))
      .toBeTruthy();
  });

  it('links everything without scripting', async () => {
    const links = [...noscriptContent(search).querySelectorAll('a')].map((node) =>
      node.getAttribute('href'),
    );
    const terms = await loadGlossary();

    expect(links.length).toBeGreaterThanOrEqual(CONCEPT_IDS.length + terms.length + 5);
    expect(links).toContain('/conceptos/cache');
    expect(links).toContain('/glosario#termino-api');
    expectRouteAnchors(links);
  });
});

describe('search index', () => {
  it('is published as a static file', async () => {
    const response = await getSearchIndex({} as never);

    expect(response.headers.get('content-type')).toContain('application/json');
    const terms = await loadGlossary();
    const aws = (await loadAwsCatalog()).concepts;
    expect(await response.json()).toHaveLength(
      CONCEPT_IDS.length + aws.length + terms.length + 5,
    );
  });
});

describe('search from any page', () => {
  it('keeps the header link usable without scripting', async () => {
    const page = await render(BaseLayout, '/rutas', { props: { title: 'Any' } });
    const link = page.document.querySelector('header [data-search-trigger]');

    expect(link?.getAttribute('href')).toBe('/buscar');
    expect(link?.hasAttribute('aria-haspopup')).toBe(false);
  });

  /** Runs the launcher script, presses Ctrl K and lists what it loaded. */
  async function openSearch({ dev, hasPreamble }: { dev: boolean; hasPreamble: boolean }) {
    const page = await render(BaseLayout, '/rutas', { props: { title: 'Any' } });
    const loaded: string[] = [];
    const toggle = vi.fn(async () => {});

    runComponentScript({
      html: page.html,
      name: 'SearchLauncher',
      source: launcherSource,
      imports: {
        '../../lib/search-launcher': launcherModule,
        get '@vitejs/plugin-react/preamble'() {
          loaded.push('preamble');
          return {};
        },
        get './search-dialog'() {
          loaded.push('dialog');
          return { toggleSearchDialog: toggle };
        },
      },
      globals: {
        document: page.document,
        window: hasPreamble ? { $RefreshReg$: () => {} } : page.window,
        DEV: dev,
      },
    });
    const before = [...loaded];
    const event = new page.window.KeyboardEvent('keydown', {
      key: 'k',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    page.document.body.dispatchEvent(event);
    await vi.waitFor(() => expect(toggle).toHaveBeenCalledTimes(1));

    return { before, loaded, prevented: event.defaultPrevented };
  }

  it('opens the dialog through the script the layout ships', async () => {
    expect(await openSearch({ dev: false, hasPreamble: false })).toEqual({
      before: [],
      loaded: ['dialog'],
      prevented: true,
    });
  });

  it('prepares React first under the dev server, on a page without islands', async () => {
    const { loaded } = await openSearch({ dev: true, hasPreamble: false });

    expect(loaded).toEqual(['preamble', 'dialog']);
  });

  it('leaves alone a dev page that already prepared React', async () => {
    const { loaded } = await openSearch({ dev: true, hasPreamble: true });

    expect(loaded).toEqual(['dialog']);
  });

  it('keeps the dialog out of the first load', () => {
    expect(launcherSource).not.toMatch(/^\s*import\b[^(]*search-dialog/m);
    expect(launcherSource).toContain("import('./search-dialog')");
  });
});

describe('concept quiz', () => {
  it('continues on the route of the level of the concept', async () => {
    const { getStaticPaths } = conceptRoute as unknown as {
      getStaticPaths: () => Promise<
        { params: { slug: string }; props: Record<string, unknown> }[]
      >;
    };
    const path = (await getStaticPaths()).find((p) => p.params.slug === 'balanceo-de-carga')!;
    const page = await render(ConceptPage, '/conceptos/balanceo-de-carga', {
      params: path.params,
      props: path.props,
    });

    expect(island(page, 'Quiz')?.getAttribute('props')).toContain('/rutas?nivel=senior');
  });
});
