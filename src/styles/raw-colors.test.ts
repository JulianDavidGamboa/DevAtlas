// Project rule: raw color values live only in the token stylesheet.
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(
  ['../**/*.{astro,tsx,ts,css,js}', '!../**/*.test.*', '!./tokens.css'],
  { query: '?raw', import: 'default', eager: true },
);

const RAW_COLOR =
  /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|(?:color|fill|stroke|background|stop-color|flood-color)\s*[:=]\s*["']?(?:white|black)\b/gi;

describe('raw colors', () => {
  const files = Object.entries(sources);

  it('scans the source files', () => {
    expect(files.length).toBeGreaterThan(10);
    expect(files.every(([, source]) => source.length > 0)).toBe(true);
  });

  it.each(files)('%s has no raw color values', (_path, source) => {
    expect(source.match(RAW_COLOR) ?? []).toEqual([]);
  });
});
