// Wiring of the real home page: inline script, noscript fallback and island.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import explorerStyles from '../components/explorer/ConceptExplorer.module.css';
import explorerCss from '../components/explorer/ConceptExplorer.module.css?raw';
import { EXPLORER_FAILED_ATTRIBUTE } from '../lib/url-state';
import HomePage from '../pages/index.astro';
import explorerFallbackSource from '../scripts/explorer-fallback.js?raw';
import filtersPendingSource from '../scripts/filters-pending.js?raw';
import { CONCEPT_IDS } from './content-collections.fakes';
import { parseCss } from './css';
import { createPageRenderer } from './render';

vi.mock('astro:content', () => import('./content-collections.fakes'));

let page: Awaited<ReturnType<Awaited<ReturnType<typeof createPageRenderer>>>>;

beforeAll(async () => {
  const render = await createPageRenderer();
  page = await render(HomePage, '/');
});

const noscriptRules = () => {
  const style = /<noscript>\s*<style>([\s\S]*?)<\/style>\s*<\/noscript>/.exec(page.html)?.[1];

  return parseCss(style ?? '');
};

const selectorsShownAs = (display: string) =>
  noscriptRules()
    .filter((rule) => rule.declarations.get('display') === `${display} !important`)
    .flatMap((rule) => rule.selectors);

const all = (selector: string) => [...page.document.querySelectorAll(selector)];

describe('home page: flash prevention', () => {
  it('inlines the pending filters script in the head', () => {
    const inline = [...page.document.head.querySelectorAll('script')].map((s) => s.textContent);

    expect(inline).toContain(filtersPendingSource);
  });
});

describe('home page: without scripting', () => {
  it('hides the filtered interface and shows the whole catalog', () => {
    expect(selectorsShownAs('none')).toEqual([
      '[data-requires-js]',
      '[data-explorer-controls]',
      '[data-explorer-filtered]',
    ]);
    expect(selectorsShownAs('flex')).toEqual([
      '[data-explorer-all]',
      '[data-concept-item][hidden]',
    ]);
  });

  it.each([
    '[data-filter="area"]',
    'input[type="search"]',
    '[data-filter="level"]',
  ])('covers the control %s', (selector) => {
    const control = page.document.querySelector(selector);

    expect(control?.closest('[data-explorer-controls]')).toBeTruthy();
  });

  it.each(['[data-results-title]', '[data-level-info]', '[role="status"]'])(
    'covers the filtered text %s',
    (selector) => {
      const element = page.document.querySelector(selector);

      expect(element?.closest('[data-explorer-filtered]')).toBeTruthy();
    },
  );

  it('reveals the catalog heading and the filtered out cards', () => {
    expect(all('[data-explorer-all]').map((node) => node.textContent?.trim())).toEqual([
      'Todos los conceptos',
    ]);
    expect(all('[data-concept-item][hidden]').length).toBeGreaterThan(0);
    expect(all('[data-concept-item]')).toHaveLength(CONCEPT_IDS.length);
  });
});

describe('home page: when the explorer cannot load', () => {
  const prefix = `:global(html[${EXPLORER_FAILED_ATTRIBUTE}]) `;
  const failedAs = (display: string) =>
    parseCss(explorerCss)
      .filter((rule) => rule.declarations.get('display') === `${display} !important`)
      .flatMap((rule) => rule.selectors)
      .filter((selector) => selector.startsWith(prefix))
      .map((selector) => selector.slice(prefix.length));

  it('inlines the listener in the head, before any island', () => {
    const inline = [...page.document.head.querySelectorAll('script')].map((s) => s.textContent);

    expect(inline).toContain(explorerFallbackSource);
  });

  // The same view as without scripting, limited to the explorer.
  it('hides the same controls and reveals the same catalog', () => {
    expect(failedAs('none')).toEqual([
      '.explorer [data-explorer-controls]',
      '.explorer [data-explorer-filtered]',
    ]);
    expect(failedAs('flex')).toEqual([
      '.explorer [data-explorer-all]',
      '.explorer [data-concept-item][hidden]',
    ]);
    expect(all(`.${explorerStyles.explorer}`)).toHaveLength(1);
  });
});

describe('home page: catalog island', () => {
  it('hydrates the explorer as soon as the page loads', () => {
    const island = all('astro-island').find((node) =>
      node.getAttribute('component-url')?.includes('ConceptExplorer'),
    );

    expect(island?.getAttribute('client')).toBe('load');
    expect(island?.querySelector('[data-explorer]')).toBeTruthy();
  });
});
