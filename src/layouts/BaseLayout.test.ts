// Wiring tests: they render the real layout, so a broken connection between
// markup and behavior fails here even when each unit still passes on its own.
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';
import ts from 'typescript';
import { beforeAll, describe, expect, it } from 'vitest';
import headerSource from '../components/SiteHeader.astro?raw';
import toggleSource from '../components/ThemeToggle.astro?raw';
import * as platformModule from '../lib/platform';
import * as themeModule from '../lib/theme';
import themeInitSource from '../scripts/theme-init.js?raw';
import BaseLayout from './BaseLayout.astro';

let container: AstroContainer;

beforeAll(async () => {
  container = await AstroContainer.create();
});

const SCRIPT_IMPORTS: Record<string, unknown> = {
  '../lib/platform': platformModule,
  '../lib/theme': themeModule,
};

/**
 * Runs the client script written in a component against the given page, after
 * checking that the rendered page ships it. The component's own code runs, so
 * removing a call from it fails the test.
 */
function runComponentScript(
  html: string,
  { name, source }: { name: string; source: string },
  globals: Record<string, unknown>,
) {
  expect(html, `${name} ships no client script`).toMatch(
    new RegExp(`<script[^>]+${name}\\.astro\\?astro&(amp;)?type=script`),
  );
  const script = /<script>([\s\S]*?)<\/script>/.exec(source)?.[1] ?? '';
  const { outputText } = ts.transpileModule(script, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const load = (specifier: string) => {
    const found = SCRIPT_IMPORTS[specifier];
    if (!found) throw new Error(`Unexpected import ${specifier}`);

    return found;
  };

  new Function('require', 'exports', ...Object.keys(globals), outputText)(
    load,
    {},
    ...Object.values(globals),
  );
}

async function renderPage(path = '/') {
  const html = await container.renderToString(BaseLayout, {
    partial: false,
    request: new Request(`https://example.test${path}`),
    props: { title: 'Test page' },
    slots: { default: '<p>Page body</p>' },
  });
  const window = new Window({ url: `https://example.test${path}` });
  window.document.write(html);

  return { html, window, document: window.document };
}

describe('BaseLayout: theme bootstrap', () => {
  it('inlines the theme script in the head, before the body', async () => {
    const { document } = await renderPage();
    const inline = [...document.head.querySelectorAll('script')].map((node) => node.textContent);

    expect(inline).toContain(themeInitSource);
  });

  it('applies a theme when the inlined script runs', async () => {
    const { document, window } = await renderPage();
    const script = [...document.head.querySelectorAll('script')].find((node) =>
      node.textContent?.includes('data-theme'),
    );
    expect(script).toBeDefined();

    new Function('window', 'document', script?.textContent ?? '')(window, document);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});

describe('BaseLayout: header navigation', () => {
  const currentLinks = async (path: string) => {
    const { document } = await renderPage(path);

    return [...document.querySelectorAll('header [aria-current]')].map((link) => [
      link.getAttribute('href'),
      link.getAttribute('aria-current'),
    ]);
  };

  it.each([
    ['/', [['/', 'page']]],
    ['/rutas', [['/rutas', 'page']]],
    ['/glosario', [['/glosario', 'page']]],
    ['/conceptos/cache', [['/', 'true']]],
    ['/buscar', [['/buscar', 'page']]],
    ['/aws', [['/aws', 'page']]],
    ['/aws/un-concepto', [['/aws', 'true']]],
  ])('marks the current destination on %s', async (path, expected) => {
    expect(await currentLinks(path)).toEqual(expected);
  });
});

describe('BaseLayout: short navigation labels', () => {
  it('keeps the full name of every destination in the header', async () => {
    const { document } = await renderPage();
    const links = [...document.querySelectorAll('header nav a')];

    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'Conceptos',
      'Rutas por nivel',
      'Glosario',
      'AWS Developer',
    ]);
    // No label may replace or hide the name.
    expect(links.filter((link) => link.hasAttribute('aria-label'))).toEqual([]);
    expect(document.querySelector('header nav [aria-hidden]')).toBeNull();
  });

  it('marks the part of a name that narrow screens hide', async () => {
    const { document } = await renderPage();
    const hidden = [...document.querySelectorAll('header nav .label-rest')];

    expect(hidden.map((node) => node.textContent)).toEqual([' por nivel', ' Developer']);
  });
});

describe('BaseLayout: theme toggle', () => {
  it('toggles the theme through the script the component ships', async () => {
    const { html, window, document } = await renderPage();
    document.documentElement.setAttribute('data-theme', 'light');

    runComponentScript(
      html,
      { name: 'ThemeToggle', source: toggleSource },
      { window, document },
    );
    const button = document.querySelector('button[aria-label="Cambiar a modo oscuro"]');
    expect(button).not.toBeNull();
    (button as unknown as HTMLButtonElement).click();

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(button?.getAttribute('aria-label')).toBe('Cambiar a modo claro');
  });
});

describe('BaseLayout: search shortcut hint', () => {
  it.each([
    ['MacIntel', '⌘K'],
    ['Win32', 'Ctrl K'],
  ])('shows the shortcut of %s through the header script', async (platform, hint) => {
    const { html, window, document } = await renderPage();
    const key = document.querySelector('header [data-search-shortcut]');
    // A wrong server value proves the script is what writes the hint.
    key!.textContent = 'pending';

    runComponentScript(
      html,
      { name: 'SiteHeader', source: headerSource },
      { window, document, navigator: { platform } },
    );

    expect(key?.textContent).toBe(hint);
  });
});

describe('BaseLayout: skip link', () => {
  it('points at the main landmark', async () => {
    const { document } = await renderPage();

    expect(document.querySelector('a.skip-link')?.getAttribute('href')).toBe('#main-content');
    expect(document.querySelector('main')?.id).toBe('main-content');
  });
});
