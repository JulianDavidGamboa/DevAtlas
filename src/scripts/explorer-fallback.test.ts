// @vitest-environment happy-dom
// When the code of the home explorer cannot load, Astro announces it with an
// event, and the page switches to the same view it offers without scripting.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { EXPLORER_FAILED_ATTRIBUTE, FILTERS_PENDING_ATTRIBUTE } from '../lib/url-state';
// The exact source that gets inlined into <head>.
import source from './explorer-fallback.js?raw';

const root = document.documentElement;

beforeAll(() => {
  new Function('document', source)(document);
});

beforeEach(() => {
  root.removeAttribute(EXPLORER_FAILED_ATTRIBUTE);
  root.setAttribute(FILTERS_PENDING_ATTRIBUTE, '');
  document.body.innerHTML =
    '<astro-island id="explorer"><div data-explorer></div></astro-island>' +
    '<astro-island id="hero"><figure></figure></astro-island>';
});

const fail = (id: string) =>
  document
    .getElementById(id)!
    .dispatchEvent(new CustomEvent('astro:hydration-error', { bubbles: true }));

describe('explorer fallback script', () => {
  it('marks the page and stops hiding results when the explorer fails', () => {
    fail('explorer');

    expect(root.hasAttribute(EXPLORER_FAILED_ATTRIBUTE)).toBe(true);
    expect(root.hasAttribute(FILTERS_PENDING_ATTRIBUTE)).toBe(false);
  });

  it('ignores the failure of any other part of the page', () => {
    fail('hero');

    expect(root.hasAttribute(EXPLORER_FAILED_ATTRIBUTE)).toBe(false);
    expect(root.hasAttribute(FILTERS_PENDING_ATTRIBUTE)).toBe(true);
  });
});
