// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchEntry } from '../../lib/site-search';
import { createBrowser } from '../../tests/island';
import SearchPalette from './SearchPalette';

const entry = (kind: SearchEntry['kind'], title: string): SearchEntry => ({
  kind,
  title,
  description: `About ${title}`,
  level: 'junior',
  area: 'Arquitectura',
  href: `/to/${title}`,
});
const entries = [
  entry('concept', 'Caché'),
  entry('concept', 'Colas'),
  entry('term', 'CDN'),
  entry('route', 'Ruta Junior'),
];

let browser: ReturnType<typeof createBrowser>;
let navigate: ReturnType<typeof vi.fn>;

async function load() {
  browser = createBrowser();
  await browser.hydrate(
    <SearchPalette entries={entries} variant="page" navigate={navigate as never} />,
  );
}

beforeEach(() => {
  navigate = vi.fn();
});

afterEach(() => {
  browser.cleanup();
});

const input = () => browser.find<HTMLInputElement>('input');
const type = (value: string) =>
  act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input(), value);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
const press = async (key: string) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });

  await act(async () => {
    input().dispatchEvent(event);
  });

  return event;
};
const options = () => browser.findAll<HTMLAnchorElement>('[role="option"]');
const titles = () =>
  options().map((node) => node.querySelector('[data-result-title]')!.textContent);
const active = () => {
  const id = input().getAttribute('aria-activedescendant');

  return id ? browser.find(`[id="${id}"] [data-result-title]`).textContent : null;
};
const selected = () =>
  options()
    .filter((node) => node.getAttribute('aria-selected') === 'true')
    .map((node) => node.querySelector('[data-result-title]')!.textContent);
const status = () => browser.find('[role="status"]').textContent;
const kind = (id: string) => browser.find<HTMLButtonElement>(`button[data-kind="${id}"]`);

describe('an entry without a level', () => {
  it('shows no level tag', async () => {
    browser = createBrowser();
    const { level: _level, ...unleveled } = entry('concept', 'Sin nivel');
    await browser.hydrate(
      <SearchPalette
        entries={[unleveled, entry('concept', 'Con nivel')]}
        variant="page"
        navigate={navigate as never}
      />,
    );

    expect(options().map((node) => node.textContent!.replace(/\s+/g, ' ').trim())).toEqual([
      'SSin nivel About Sin nivel ↵',
      'CCon nivel About Con nivel JUNIOR↵',
    ]);
  });
});

describe('combobox semantics', () => {
  it('connects the input with the list of results', async () => {
    await load();

    expect(input().getAttribute('role')).toBe('combobox');
    expect(input().getAttribute('aria-expanded')).toBe('true');
    expect(input().getAttribute('aria-autocomplete')).toBe('list');
    expect(input().labels![0]!.textContent).toContain('Buscar en Dev Atlas');
    const list = browser.find('[role="listbox"]');
    expect(input().getAttribute('aria-controls')).toBe(list.id);
    expect(list.getAttribute('aria-label')).toBe('Resultados');
    expect(options().every((node) => node.tabIndex === -1)).toBe(true);
    expect(active()).toBe('Caché');
    expect(selected()).toEqual(['Caché']);
  });

  it('groups the results under named headings', async () => {
    await load();

    const groups = browser.findAll('[role="listbox"] [role="group"]');
    expect(
      groups.map((group) => browser.find(`[id="${group.getAttribute('aria-labelledby')}"]`).textContent),
    ).toEqual(['Conceptos', 'Glosario', 'Rutas por nivel']);
    expect(options()[0]!.getAttribute('href')).toBe('/to/Caché');
    expect(options()[0]!.textContent).toContain('About Caché');
    expect(options()[0]!.textContent).toContain('JUNIOR');
  });
});

describe('searching', () => {
  it('narrows the results, selects the first and announces the count', async () => {
    await load();
    expect(status()).toBe('4 resultados');

    await press('ArrowDown');
    await type('c');
    expect(selected()).toEqual(['Caché']);
    await type('cola');

    expect(titles()).toEqual(['Colas']);
    expect(status()).toBe('1 resultado');
  });

  it('explains an empty result outside the list', async () => {
    await load();

    await type('zzz');

    expect(options()).toEqual([]);
    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(input().hasAttribute('aria-activedescendant')).toBe(false);
    expect(browser.find('[data-empty]').textContent).toContain('Nada para “zzz”');
    expect(browser.find('[data-empty] a').getAttribute('href')).toBe('/');
    expect(browser.find('[data-empty]').closest('[role="listbox"]')).toBeNull();
    expect(status()).toBe('0 resultados');
  });

  it('filters by kind, with a count for each', async () => {
    await load();
    expect(browser.find('[role="group"][aria-label="Filtrar por tipo"]')).toBeTruthy();
    expect(
      browser.findAll('button[data-kind]').map((node) => node.textContent),
    ).toEqual(['Todo 4', 'Conceptos 2', 'Glosario 1', 'Rutas 1']);
    expect(kind('all').getAttribute('aria-pressed')).toBe('true');
    await press('ArrowDown');

    await act(async () => kind('term').click());

    expect(titles()).toEqual(['CDN']);
    expect(selected()).toEqual(['CDN']);
    expect(kind('term').getAttribute('aria-pressed')).toBe('true');
    expect(status()).toBe('1 resultado');
  });
});

describe('keyboard', () => {
  it('moves with the arrows without leaving the list or the input', async () => {
    await load();
    input().focus();

    expect((await press('ArrowDown')).defaultPrevented).toBe(true);
    expect(active()).toBe('Colas');
    await press('ArrowUp');
    await press('ArrowUp');
    expect(active()).toBe('Caché');
    for (let times = 0; times < 6; times += 1) await press('ArrowDown');
    expect(active()).toBe('Ruta Junior');
    expect(document.activeElement).toBe(input());
  });

  it('opens the selected result with Enter', async () => {
    await load();
    await press('ArrowDown');

    await press('Enter');

    expect(navigate).toHaveBeenCalledExactlyOnceWith('/to/Colas');
  });

  it('does nothing with Enter when there is no result', async () => {
    await load();
    await type('zzz');

    await press('Enter');

    expect(navigate).not.toHaveBeenCalled();
  });

  it('clears the search of the page with Escape', async () => {
    await load();
    await type('cola');

    expect((await press('Escape')).defaultPrevented).toBe(true);

    expect(input().value).toBe('');
    expect(titles()).toHaveLength(4);
  });

  it('selects the result under the pointer', async () => {
    await load();

    await act(async () => {
      options()[2]!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
    });

    expect(active()).toBe('CDN');
  });
});
