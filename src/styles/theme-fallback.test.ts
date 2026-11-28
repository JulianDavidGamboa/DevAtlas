// Without scripting nothing sets data-theme, so the stylesheet itself has to
// follow a dark system preference.
import { describe, expect, it } from 'vitest';
import { parseCss } from '../tests/css';
import tokens from './tokens.css?raw';

const rules = parseCss(tokens);
const chosen = rules.find((rule) => rule.selectors.includes("[data-theme='dark']"));
const system = rules.find((rule) => rule.selectors.includes(':root:not([data-theme])'));

describe('dark theme without scripting', () => {
  it('applies only for a dark system preference and no explicit theme', () => {
    expect(system?.atRules).toEqual(['@media (prefers-color-scheme: dark)']);
    expect(system?.selectors).toEqual([':root:not([data-theme])']);
  });

  it('declares exactly the tokens of the dark theme', () => {
    expect(chosen!.declarations.size).toBeGreaterThan(70);
    expect([...system!.declarations]).toEqual([...chosen!.declarations]);
  });
});
