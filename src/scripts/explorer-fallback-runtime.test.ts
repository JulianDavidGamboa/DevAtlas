// @vitest-environment happy-dom
// The fallback depends on an event of Astro's island runtime. This runs the
// scripts the installed Astro inlines into the pages, with an explorer whose code
// cannot be downloaded, so an upgrade that renames or moves the event fails here.
//
// These are internal modules of Astro: if an upgrade moves them, point this test
// at the new ones and check the fallback again.
import loadDirective from '@astrojs/runtime/_internal/client/load.prebuilt.js';
import islandRuntime from '@astrojs/runtime/_internal/server/astro-island.prebuilt.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { EXPLORER_FAILED_ATTRIBUTE, FILTERS_PENDING_ATTRIBUTE } from '../lib/url-state';
import fallback from './explorer-fallback.js?raw';

const root = document.documentElement;
const COMPONENT_URL = '/_astro/ConceptExplorer.missing.js';
let logged: ReturnType<typeof vi.spyOn>;

beforeAll(() => {
  // The runtime reports the failure on the console; keep the test output clean.
  logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  root.setAttribute(FILTERS_PENDING_ATTRIBUTE, '');
  // In the order of the page: the head script, then the scripts of the island.
  for (const script of [fallback, loadDirective, islandRuntime]) new Function(script)();
  document.body.innerHTML =
    `<astro-island ssr client="load" component-url="${COMPONENT_URL}" ` +
    `component-export="default" opts='{"name":"ConceptExplorer","value":true}'>` +
    '<div data-explorer></div></astro-island>';
});

afterAll(() => {
  logged.mockRestore();
});

describe('explorer fallback with the island runtime of Astro', () => {
  it('shows the fallback view when the code of the explorer cannot be downloaded', async () => {
    // The runtime tries the download a second time after one second.
    await vi.waitFor(
      () => expect(root.hasAttribute(EXPLORER_FAILED_ATTRIBUTE)).toBe(true),
      { timeout: 10_000, interval: 50 },
    );

    expect(root.hasAttribute(FILTERS_PENDING_ATTRIBUTE)).toBe(false);
    // The failure came from that download.
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining(COMPONENT_URL),
      expect.anything(),
    );
  });
});
