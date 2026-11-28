import { describe, expect, it } from 'vitest';
// The exact source that gets inlined into <head>.
import filtersPendingSource from './filters-pending.js?raw';
import { createRoot } from '../lib/theme.fakes';
import { FILTERS_PENDING_ATTRIBUTE } from '../lib/url-state';

function run(search: string) {
  let removed = false;
  const root = {
    ...createRoot(),
    removeAttribute(name: string) {
      if (name === FILTERS_PENDING_ATTRIBUTE) removed = true;
    },
  };
  const timers: { callback: () => void; delay: number }[] = [];
  const window = {
    location: { search },
    setTimeout: (callback: () => void, delay: number) => {
      timers.push({ callback, delay });
    },
  };

  new Function('window', 'document', filtersPendingSource)(window, { documentElement: root });

  return {
    timers,
    pending: () => root.getAttribute(FILTERS_PENDING_ATTRIBUTE) !== null,
    wasRevealed: () => removed,
  };
}

describe('filters pending script', () => {
  it.each(['?area=db', '?nivel=senior', '?ref=mail&nivel=junior'])(
    'hides the default results until the filters of %j are applied',
    (search) => {
      expect(run(search).pending()).toBe(true);
    },
  );

  it.each(['', '?ref=mail', '?subarea=db', '?q=area='])(
    'leaves the results visible for %j',
    (search) => {
      const page = run(search);

      expect(page.pending()).toBe(false);
      expect(page.timers).toEqual([]);
    },
  );

  it('reveals the results anyway if the island never loads', () => {
    const page = run('?area=db');
    expect(page.timers).toHaveLength(1);
    // Long enough for the island to load on a slow connection, so the wrong
    // results do not flash, and short enough to not leave the page empty.
    expect(page.timers[0]?.delay).toBeGreaterThanOrEqual(3000);
    expect(page.timers[0]?.delay).toBeLessThanOrEqual(5000);
    expect(page.wasRevealed()).toBe(false);

    page.timers[0]?.callback();

    expect(page.wasRevealed()).toBe(true);
  });
});
