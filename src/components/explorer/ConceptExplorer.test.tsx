// @vitest-environment happy-dom
import { act } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SEED_AREAS, SEED_CONCEPTS } from '../../lib/seed.fixtures';
import { FILTERS_PENDING_ATTRIBUTE } from '../../lib/url-state';
import ConceptExplorer from './ConceptExplorer';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const element = <ConceptExplorer areas={SEED_AREAS} concepts={SEED_CONCEPTS} />;

let root: Root | undefined;
let container: HTMLDivElement;
let errors: unknown[] = [];

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.history.replaceState(null, '', '/');
  errors = [];
  vi.spyOn(console, 'error').mockImplementation((...args) => {
    errors.push(args);
  });
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  container.remove();
  document.documentElement.removeAttribute(FILTERS_PENDING_ATTRIBUTE);
  vi.restoreAllMocks();
  expect(errors).toEqual([]);
});

/** Hydrates the server markup, as the browser does with the static page. */
async function load(url = '/', beforeHydration?: () => void) {
  window.history.replaceState(null, '', url);
  container.innerHTML = renderToString(element);
  beforeHydration?.();
  await act(async () => {
    root = hydrateRoot(container, element, {
      onRecoverableError: (error) => errors.push(error),
    });
  });
}

const find = <T extends Element = HTMLElement>(selector: string) => {
  const found = container.querySelector<T>(selector);
  if (!found) throw new Error(`Nothing matches ${selector}`);

  return found;
};

const findAll = (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)];

const visibleTitles = () =>
  findAll('[data-concept-item]:not([hidden]) h3').map((node) => node.textContent);

const areaButtons = () => findAll('[data-filter="area"] button');
const levelButtons = () => findAll('[data-filter="level"] button');

/** Visible label and counter of a filter button, e.g. "Arquitectura:9". */
const describeButton = (button: HTMLElement) =>
  `${button.querySelector('[data-label]')?.textContent}:${
    button.querySelector('[data-count]')?.textContent
  }`;

const pressed = (buttons: HTMLElement[]) =>
  buttons.filter((button) => button.getAttribute('aria-pressed') === 'true').map(describeButton);

const button = (label: string) => {
  const found = findAll('button').find(
    (node) => (node.querySelector('[data-label]') ?? node).textContent === label,
  );
  if (!found) throw new Error(`No button ${label}`);

  return found;
};

const click = (label: string) => act(async () => button(label).click());

const status = () => find('[role="status"]').textContent;
const url = () => `${window.location.pathname}${window.location.search}`;

async function type(value: string) {
  const input = find<HTMLInputElement>('input[type="search"]');
  await act(async () => {
    // React tracks the value property, so the native setter is needed.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

async function traverseTo(search: string) {
  await act(async () => {
    window.history.replaceState(null, '', `/${search}`);
    window.dispatchEvent(new window.PopStateEvent('popstate'));
  });
}

describe('server markup', () => {
  beforeEach(() => {
    container.innerHTML = renderToString(element);
  });

  it('links every concept, so the catalog is crawlable', () => {
    const links = findAll('[data-concept-item] a').map((link) => link.getAttribute('href'));

    expect(links).toHaveLength(SEED_CONCEPTS.length);
    expect(links).toContain('/conceptos/balanceo-de-carga');
    expect(links).toContain('/conceptos/ebpf-y-el-kernel');
  });

  it('shows the default filters without scripting', () => {
    expect(visibleTitles()).toHaveLength(9);
    expect(pressed(areaButtons())).toEqual(['Arquitectura:9']);
    expect(pressed(levelButtons())).toEqual(['Todos los niveles:9']);
    expect(status()).toContain('9 conceptos');
  });

  it('describes both filter groups', () => {
    const areas = find('[data-filter="area"]');
    const heading = container.querySelector(`#${areas.getAttribute('aria-labelledby')}`);

    expect(areas.getAttribute('role')).toBe('group');
    expect(heading?.textContent).toBe('Áreas');
    expect(find('[data-filter="level"]').getAttribute('role')).toBe('group');
    expect(find('[data-filter="level"]').getAttribute('aria-label')).toBe(
      'Filtrar por seniority',
    );
    expect(find('input[type="search"]').getAttribute('aria-label')).toBe('Buscar concepto');
  });

  it('names each counter for screen readers, in singular or plural', () => {
    const names = levelButtons().map((node) => node.textContent);

    expect(names).toContain('Trainee1 concepto');
    expect(names).toContain('Semisenior3 conceptos');
    expect(areaButtons().map((node) => node.textContent)).toContain('Arquitectura9 conceptos');
  });

  it('lists the filters in design order', () => {
    expect(areaButtons().map(describeButton)).toEqual([
      'Todas las áreas:63',
      'Programación:8',
      'Web y APIs:6',
      'Bases de datos:7',
      'Arquitectura:9',
      'Infraestructura y DevOps:7',
      'Sistemas distribuidos:6',
      'Seguridad:7',
      'Calidad y pruebas:6',
      'Redes y sistemas operativos:7',
    ]);
    expect(levelButtons().map(describeButton)).toEqual([
      'Todos los niveles:9',
      'Trainee:1',
      'Junior:0',
      'Semisenior:3',
      'Senior:3',
      'Master:2',
    ]);
  });
});

describe('direct load', () => {
  it('applies the filters from the URL and reveals the results', async () => {
    document.documentElement.setAttribute(FILTERS_PENDING_ATTRIBUTE, '');

    await load('/?area=db&nivel=senior');

    expect(visibleTitles()).toEqual(['Sharding', 'Replicación y réplicas de lectura']);
    expect(pressed(areaButtons())).toEqual(['Bases de datos:2']);
    expect(pressed(levelButtons())).toEqual(['Senior:2']);
    expect(url()).toBe('/?area=db&nivel=senior');
    expect(document.documentElement.hasAttribute(FILTERS_PENDING_ATTRIBUTE)).toBe(false);
  });

  it('replaces invalid values with the defaults without adding history', async () => {
    const entries = window.history.length;

    await load('/?area=nope&nivel=expert');

    expect(url()).toBe('/');
    expect(window.history.length).toBe(entries);
    expect(visibleTitles()).toHaveLength(9);
  });

  it('keeps what was typed before the page became interactive', async () => {
    await load('/', () => {
      find<HTMLInputElement>('input[type="search"]').value = 'cache';
    });

    expect(visibleTitles()).toEqual(['Caché']);
  });
});

describe('filtering', () => {
  it('updates cards, counters, heading and URL', async () => {
    await load();

    await click('Bases de datos');

    expect(url()).toBe('/?area=db');
    expect(find('[data-results-title]').textContent).toBe('Bases de datos');
    expect(visibleTitles()).toHaveLength(7);
    expect(pressed(levelButtons())).toEqual(['Todos los niveles:7']);

    await click('Semisenior');

    expect(url()).toBe('/?area=db&nivel=semisenior');
    expect(visibleTitles()).toEqual(['Índices en bases de datos', 'Transacciones y ACID']);
    expect(pressed(areaButtons())).toEqual(['Bases de datos:2']);
    expect(status()).toBe('2 conceptos en Bases de datos, nivel Semisenior');
  });

  it('describes the selected level', async () => {
    await load();

    await click('Senior');

    expect(find('[data-level-info]').textContent).toBe(
      'Senior. Diseñas sistemas. Tradeoffs, fallos y escala.',
    );
  });

  it('adds no history entry when the selection does not change', async () => {
    await load();
    const push = vi.spyOn(window.history, 'pushState');

    await click('Arquitectura');
    await click('Todos los niveles');

    expect(push).not.toHaveBeenCalled();
  });

  it('adds one history entry per change', async () => {
    await load();
    const push = vi.spyOn(window.history, 'pushState');

    await click('Seguridad');
    await click('Junior');

    expect(push).toHaveBeenCalledTimes(2);
  });

  it('follows back and forward navigation', async () => {
    await load();
    await click('Seguridad');

    await traverseTo('');
    expect(pressed(areaButtons())).toEqual(['Arquitectura:9']);

    await traverseTo('?area=sec');
    expect(pressed(areaButtons())).toEqual(['Seguridad:7']);

    await traverseTo('?area=bogus&nivel=master');
    expect(pressed(areaButtons())).toEqual(['Arquitectura:2']);
    expect(url()).toBe('/?area=arq&nivel=master');
  });
});

describe('search', () => {
  it('filters cards and counters without touching the URL', async () => {
    await load();

    await type('CACHE');

    expect(visibleTitles()).toEqual(['Caché']);
    expect(pressed(areaButtons())).toEqual(['Arquitectura:1']);
    expect(levelButtons().map(describeButton)).toContain('Semisenior:1');
    expect(status()).toContain('1 concepto en Arquitectura');
    expect(url()).toBe('/');
  });
});

describe('empty state', () => {
  const emptyHeading = () => container.querySelector('[data-empty] h3')?.textContent;

  it('appears only when nothing matches', async () => {
    await load();
    expect(emptyHeading()).toBeUndefined();

    await click('Junior');

    expect(emptyHeading()).toBe('Aún no hay conceptos con estos filtros');
    expect(status()).toContain('0 conceptos');
  });

  it('removes every filter and moves focus to the results', async () => {
    await load('/?area=arq&nivel=junior');
    await type('zzz');

    await click('Quitar filtros');

    expect(url()).toBe('/?area=all');
    expect(find<HTMLInputElement>('input[type="search"]').value).toBe('');
    expect(visibleTitles()).toHaveLength(SEED_CONCEPTS.length);
    expect(pressed(areaButtons())).toEqual(['Todas las áreas:63']);
    expect(pressed(levelButtons())).toEqual(['Todos los niveles:63']);
    expect(document.activeElement).toBe(find('[data-results-title]'));
  });
});
