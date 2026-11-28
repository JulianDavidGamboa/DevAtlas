// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Term } from '../../lib/glossary';
import { createBrowser } from '../../tests/island';
import GlossaryExplorer from './GlossaryExplorer';

const areas = [
  { id: 'db', name: 'Bases de datos', iconPath: 'M0 0' },
  { id: 'net', name: 'Redes', iconPath: 'M0 0' },
];
const term = (id: string, name: string, area: string, concept?: string): Term => ({
  id,
  term: name,
  area,
  areaName: areas.find((candidate) => candidate.id === area)!.name,
  level: 'junior',
  definition: `Definition of ${name}.`,
  concept: concept ? { slug: concept, title: 'Related' } : undefined,
});
const terms = [
  term('indice', 'Índice', 'db', 'indices'),
  term('latencia', 'Latencia', 'net'),
  term('lider', 'Líder', 'db'),
];

let browser: ReturnType<typeof createBrowser>;

async function load(hash = '') {
  window.history.replaceState(null, '', `/glosario${hash}`);
  browser = createBrowser();
  await browser.hydrate(<GlossaryExplorer terms={terms} areas={areas} />);
}

afterEach(() => {
  browser.cleanup();
});

const names = () =>
  browser.findAll('[data-term] [data-term-name]').map((node) => node.textContent);
const input = () => browser.find<HTMLInputElement>('input[type="search"]');
const type = (value: string) =>
  act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input(), value);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
const areaButton = (id: string) => browser.find<HTMLButtonElement>(`button[data-area="${id}"]`);
const counts = () =>
  browser.findAll('button[data-area] [data-count]').map((node) => node.textContent);
const status = () => browser.find('[role="status"]').textContent;
const letters = () =>
  browser.findAll('nav[aria-label="Índice alfabético"] a').map((node) => node.textContent);

describe('glossary list', () => {
  it('shows every term with its level, area and related concept', async () => {
    await load();

    expect(names()).toEqual(['Índice', 'Latencia', 'Líder']);
    const first = browser.find('[data-term="indice"]').textContent;
    expect(first).toContain('Junior');
    expect(first).toContain('Bases de datos');
    expect(first).toContain('Definition of Índice.');
    expect(browser.find('[data-term="indice"] a').getAttribute('href')).toBe(
      '/conceptos/indices',
    );
    expect(browser.find('[data-term="indice"] a').textContent).toBe('Ver concepto: Related');
    expect(browser.find('[data-term="latencia"]').querySelector('a')).toBeNull();
  });

  it('indexes the letters in use and marks where each one starts', async () => {
    await load();

    expect(letters()).toEqual(['I', 'L']);
    for (const link of browser.findAll('nav[aria-label="Índice alfabético"] a')) {
      const target = browser.find(link.getAttribute('href')!);
      expect(target.getAttribute('data-letter')).toBe(link.textContent);
    }
    expect(browser.findAll('[data-letter="L"]')).toHaveLength(1);
    expect(browser.findAll('nav [aria-hidden="true"]')).toHaveLength(24);
  });

  it('gives each term an address', async () => {
    await load();

    expect(browser.find('#termino-latencia').textContent).toBe('Latencia');
  });
});

describe('search and filters', () => {
  it('searches without minding accents and announces the count', async () => {
    await load();
    expect(status()).toBe('3 términos');
    expect(input().getAttribute('aria-label')).toBe('Buscar término');

    await type('indice');

    expect(names()).toEqual(['Índice']);
    expect(status()).toBe('1 término');
    expect(counts()).toEqual(['1', '1', '0']);
    expect(letters()).toEqual(['I']);
  });

  it('filters by area and says which one is pressed', async () => {
    await load();
    expect(counts()).toEqual(['3', '2', '1']);
    expect(areaButton('all').getAttribute('aria-pressed')).toBe('true');

    await act(async () => areaButton('db').click());

    expect(names()).toEqual(['Índice', 'Líder']);
    expect(areaButton('db').getAttribute('aria-pressed')).toBe('true');
    expect(areaButton('all').getAttribute('aria-pressed')).toBe('false');
    expect(
      browser.find('[role="group"]').getAttribute('aria-label'),
    ).toBe('Filtrar por área');
  });

  it('offers to remove the filters when nothing is left', async () => {
    await load();
    await act(async () => areaButton('net').click());
    await type('indice');
    expect(names()).toEqual([]);
    expect(browser.find('[data-empty]').textContent).toContain('No encontramos ese término');

    await browser.click('Quitar filtros');

    expect(names()).toHaveLength(3);
    expect(input().value).toBe('');
    expect(document.activeElement).toBe(input());
  });
});

describe('arriving at a term', () => {
  const go = (hash: string) =>
    act(async () => {
      window.history.replaceState(null, '', `/glosario${hash}`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

  it('removes the filters that hide it and moves the focus there', async () => {
    await load();
    await type('indice');

    await go('#termino-latencia');

    expect(names()).toHaveLength(3);
    expect(document.activeElement).toBe(browser.find('#termino-latencia'));
  });

  it('focuses the term of the address on load', async () => {
    await load('#termino-lider');

    expect(document.activeElement).toBe(browser.find('#termino-lider'));
  });

  it('leaves the filters alone for other addresses', async () => {
    await load();
    await type('indice');

    await go('#main-content');
    await go('#termino-unknown');

    expect(names()).toEqual(['Índice']);
  });
});
