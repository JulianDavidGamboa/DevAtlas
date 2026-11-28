// The inline script marks the page as pending (see scripts/filters-pending.js);
// the stylesheet of the explorer is what actually hides the results meanwhile.
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SEED_AREAS, SEED_CONCEPTS } from '../../lib/seed.fixtures';
import { FILTERS_PENDING_ATTRIBUTE } from '../../lib/url-state';
import { parseCss } from '../../tests/css';
import ConceptExplorer from './ConceptExplorer';
import styles from './ConceptExplorer.module.css';
import explorerCss from './ConceptExplorer.module.css?raw';

describe('flash prevention styles', () => {
  const selector = `:global(html[${FILTERS_PENDING_ATTRIBUTE}]) .explorer`;

  it('hides the explorer while the filters are pending', () => {
    const rule = parseCss(explorerCss).find((candidate) => candidate.selectors.includes(selector));

    expect(rule?.declarations.get('visibility')).toBe('hidden');
    // Unconditional: no media query may turn it off.
    expect(rule?.atRules).toEqual([]);
  });

  it('styles the element that wraps the whole explorer with that class', () => {
    const html = renderToString(
      <ConceptExplorer areas={SEED_AREAS} concepts={SEED_CONCEPTS} />,
    );

    expect(styles.explorer).toBeTruthy();
    expect(html.startsWith(`<div class="${styles.explorer}" data-explorer="true">`)).toBe(true);
  });
});
