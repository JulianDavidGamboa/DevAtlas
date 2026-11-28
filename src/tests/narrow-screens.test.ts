// Reflow and text spacing at 320 CSS pixels (WCAG 1.4.10 and 1.4.12), which a
// DOM without layout cannot measure: these pin the rules that fix real overflows.
import { describe, expect, it } from 'vitest';
import heroSource from '../components/home/HomeHero.astro?raw';
import paletteCss from '../components/search/SearchPalette.module.css?raw';
import { parseCss } from './css';

describe('home hero heading', () => {
  it('breaks a long word instead of scrolling the page sideways', () => {
    const style = /<style>([\s\S]*?)<\/style>/.exec(heroSource)![1]!;
    const heading = parseCss(style).find((rule) => rule.selectors.includes('h1'));

    expect(heading?.declarations.get('overflow-wrap')).toBe('break-word');
  });
});

describe('search results on very narrow screens', () => {
  it('shows each description in full instead of cutting it off', () => {
    const wrapped = parseCss(paletteCss).find(
      (rule) =>
        rule.selectors.includes('.description') &&
        rule.atRules.includes('@media (max-width: 359px)'),
    );

    expect(wrapped?.declarations.get('white-space')).toBe('normal');
  });
});
