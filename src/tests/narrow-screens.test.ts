// Reflow and text spacing at 320 CSS pixels (WCAG 1.4.10 and 1.4.12), which a
// DOM without layout cannot measure: these pin the rules that fix real overflows.
import { describe, expect, it } from 'vitest';
import heroSource from '../components/home/HomeHero.astro?raw';
import headerSource from '../components/SiteHeader.astro?raw';
import paletteCss from '../components/search/SearchPalette.module.css?raw';
import { parseCss } from './css';

describe('home hero heading', () => {
  it('breaks a long word instead of scrolling the page sideways', () => {
    const style = /<style>([\s\S]*?)<\/style>/.exec(heroSource)![1]!;
    const heading = parseCss(style).find((rule) => rule.selectors.includes('h1'));

    expect(heading?.declarations.get('overflow-wrap')).toBe('break-word');
  });
});

// Widths calculated from the font metrics and checked in a browser.
describe('header with four destinations', () => {
  const style = /<style>([\s\S]*?)<\/style>/.exec(headerSource)![1]!;
  const ruleAt = (width: string, selector: string) =>
    parseCss(style).find(
      (rule) =>
        rule.selectors.includes(selector) &&
        rule.atRules.includes(`@media (max-width: ${width})`),
    );

  it('moves the navigation to its own row before it stops fitting in one', () => {
    expect(ruleAt('959px', '.main-nav')?.declarations.get('width')).toBe('100%');
  });

  it('shortens the labels below 500px without removing them from the page', () => {
    const rest = ruleAt('499px', '.label-rest')?.declarations;

    expect(rest?.get('position')).toBe('absolute');
    expect(rest?.get('clip-path')).toBe('inset(50%)');
    expect(rest?.has('display')).toBe(false);
    expect(rest?.has('visibility')).toBe(false);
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
