// The icons and the social image are generated once by
// scripts/generate-brand-assets.mjs and committed under public/.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import generator from '../../scripts/generate-brand-assets.mjs?raw';
import BaseLayout from '../layouts/BaseLayout.astro';
import tokens from '../styles/tokens.css?raw';
import { createPageRenderer } from './render';

const publicFile = (name: string) =>
  fileURLToPath(new URL(`../../public/${name.replace(/^\//, '')}`, import.meta.url));

const read = (name: string) => readFileSync(publicFile(name));

/** Width and height from the header of a PNG file. */
function pngSize(data: Buffer) {
  expect(data.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');

  return [data.readUInt32BE(16), data.readUInt32BE(20)];
}

/** Value of a token in the light (first) or dark (later) block. */
function token(name: string, theme: 'light' | 'dark') {
  const values = [...tokens.matchAll(new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`, 'g'))];

  return (theme === 'light' ? values[0] : values.at(-1))![1]!;
}

describe('brand assets', () => {
  it.each([
    ['apple-touch-icon.png', 180, 180],
    ['icon-192.png', 192, 192],
    ['icon-512.png', 512, 512],
    ['og-image.png', 1200, 630],
  ])('ships %s at %ix%i', (name, width, height) => {
    expect(pngSize(read(name))).toEqual([width, height]);
  });

  it('keeps the social image light enough for the networks that cap it', () => {
    expect(read('og-image.png').length).toBeLessThan(300_000);
  });

  it('ships a favicon.ico with the small sizes inside', () => {
    const data = read('favicon.ico');
    const count = data.readUInt16LE(4);

    expect([data.readUInt16LE(0), data.readUInt16LE(2)]).toEqual([0, 1]);
    const images = Array.from({ length: count }, (_, index) => {
      const entry = 6 + index * 16;
      const size = data.readUInt32LE(entry + 8);
      const offset = data.readUInt32LE(entry + 12);

      return [data.readUInt8(entry), ...pngSize(data.subarray(offset, offset + size))];
    });
    expect(images).toEqual([
      [16, 16, 16],
      [32, 32, 32],
      [48, 48, 48],
    ]);
  });

  it('draws the SVG favicon with the colors of both themes', () => {
    const svg = read('favicon.svg').toString('utf8');

    expect(svg).toContain('<svg');
    expect(svg).toContain('prefers-color-scheme: dark');
    for (const theme of ['light', 'dark'] as const) {
      expect(svg).toContain(token('color-ink', theme));
      expect(svg).toContain(token('color-bg', theme));
    }
    // Outlines, so no font is needed to render it.
    expect(svg).toContain('<path');
    expect(svg).not.toContain('<text');
  });

  it('describes the icons in a manifest', () => {
    const manifest = JSON.parse(read('site.webmanifest').toString('utf8'));

    expect(manifest).toMatchObject({
      name: 'Dev Atlas',
      short_name: 'Dev Atlas',
      lang: 'es',
      display: 'browser',
      background_color: token('color-bg', 'light'),
      theme_color: token('color-bg', 'light'),
    });
    expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual([
      '192x192',
      '512x512',
    ]);
    for (const icon of manifest.icons) expect(existsSync(publicFile(icon.src))).toBe(true);
  });

  it('promises no animated diagrams in the texts of the manifest', () => {
    expect(read('site.webmanifest').toString('utf8')).not.toMatch(/animad|animaci|animar|diagrama/i);
  });

  it('takes its colors from the tokens instead of repeating them', () => {
    expect(generator).toContain('tokens.css');
    expect(generator.match(/#[0-9a-f]{6}\b/gi) ?? []).toEqual([]);
  });
});

describe('icons linked by every page', () => {
  let links: string[][];

  beforeAll(async () => {
    const render = await createPageRenderer();
    const page = await render(BaseLayout, '/', { props: { title: 'Test page' } });
    links = [
      ...page.document.querySelectorAll(
        'head link[rel="icon"], head link[rel="apple-touch-icon"], head link[rel="manifest"]',
      ),
    ].map((link) => [link.getAttribute('rel')!, link.getAttribute('href')!]);
  });

  it('declares the whole set', () => {
    expect(links).toEqual([
      ['icon', '/favicon.ico'],
      ['icon', '/favicon.svg'],
      ['apple-touch-icon', '/apple-touch-icon.png'],
      ['manifest', '/site.webmanifest'],
    ]);
  });

  it('links only files that exist', () => {
    for (const [, href] of links) expect(existsSync(publicFile(href!)), href).toBe(true);
  });
});
