// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVEL_IDS } from '../../lib/levels';
import { PROGRESS_KEY } from '../../lib/route-progress';
import type { Route } from '../../lib/routes';
import { FILTERS_PENDING_ATTRIBUTE } from '../../lib/url-state';
import { createBrowser } from '../../tests/island';
import RouteExplorer from './RouteExplorer';

const routes: Route[] = LEVEL_IDS.map((level) => ({
  level,
  summary: `Summary ${level}`,
  outcomes: [`Outcome ${level}`],
  recommendation: 'Go.',
  stages: [
    {
      title: `Stage ${level}`,
      description: 'About',
      concepts: [
        { slug: `${level}-a`, title: `${level} A`, areaName: 'Arquitectura' },
        { slug: `${level}-b`, title: `${level} B`, areaName: 'Seguridad' },
      ],
    },
  ],
}));

let browser: ReturnType<typeof createBrowser>;

async function load(search = '') {
  browser?.unmount();
  browser?.container.remove();
  window.history.replaceState(null, '', `/rutas${search}`);
  browser = createBrowser();
  await browser.hydrate(<RouteExplorer routes={routes} />);
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute(FILTERS_PENDING_ATTRIBUTE);
});

afterEach(() => {
  browser.cleanup();
  browser = undefined as never;
});

const levelButton = (level: string) =>
  browser.find<HTMLButtonElement>(`[data-route-levels] button[data-level="${level}"]`);
const selected = () =>
  browser
    .findAll('[data-route-levels] button[aria-pressed="true"]')
    .map((node) => node.getAttribute('data-level'));
const shownPanels = () =>
  browser
    .findAll('[data-route-panel]:not([hidden])')
    .map((node) => node.getAttribute('data-route-panel'));
const choose = (level: string) => act(async () => levelButton(level).click());
const box = (slug: string) => browser.find<HTMLInputElement>(`input[data-concept="${slug}"]`);
const mark = (slug: string) => act(async () => box(slug).click());
const panel = (level = 'senior') => browser.find(`[data-route-panel="${level}"]`);
const count = (level = 'senior') =>
  panel(level).querySelector('[data-progress-count]')!.textContent;
const bar = (level = 'senior') => panel(level).querySelector('[role="progressbar"]')!;
const seen = (level: string) => levelButton(level).querySelector('[data-seen]')!.textContent;
const completion = (level = 'senior') =>
  panel(level).querySelector('[data-completion]')!.textContent;
const announcement = () => browser.find('[data-announcement]').textContent;
const stored = () => JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!).done;

describe('choosing a route', () => {
  it('starts on the senior route', async () => {
    await load();

    expect(selected()).toEqual(['senior']);
    expect(shownPanels()).toEqual(['senior']);
    expect(browser.find('[data-route-levels]').getAttribute('role')).toBe('group');
    expect(browser.find('[data-route-levels]').getAttribute('aria-label')).toBe(
      'Nivel de la ruta',
    );
  });

  it('keeps every route in the page', async () => {
    await load();

    expect(browser.findAll('[data-route-panel] a[href^="/conceptos/"]')).toHaveLength(10);
  });

  it('opens the level of the URL and reveals the page', async () => {
    document.documentElement.setAttribute(FILTERS_PENDING_ATTRIBUTE, '');

    await load('?nivel=junior');

    expect(selected()).toEqual(['junior']);
    expect(shownPanels()).toEqual(['junior']);
    expect(document.documentElement.hasAttribute(FILTERS_PENDING_ATTRIBUTE)).toBe(false);
  });

  it('cleans an unknown level from the URL', async () => {
    await load('?nivel=semi&ref=a');

    expect(selected()).toEqual(['senior']);
    expect(window.location.search).toBe('?ref=a');
  });

  it('writes the choice to the URL and follows the history', async () => {
    await load();

    await choose('master');
    expect(window.location.search).toBe('?nivel=master');
    expect(shownPanels()).toEqual(['master']);

    await act(async () => {
      window.history.replaceState(null, '', '/rutas?nivel=trainee');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(shownPanels()).toEqual(['trainee']);
  });

  it('goes on to the next level and moves the focus there', async () => {
    await load('?nivel=trainee');

    await browser.click('Seguir con Junior');

    expect(shownPanels()).toEqual(['junior']);
    expect(document.activeElement).toBe(levelButton('junior'));
  });

  it('offers no next level after the last one', async () => {
    await load('?nivel=master');

    expect(panel('master').querySelector('[data-next]')).toBeNull();
  });
});

describe('marking progress', () => {
  it('labels each checkbox with its concept', async () => {
    await load();

    expect(box('senior-a').type).toBe('checkbox');
    expect(box('senior-a').getAttribute('aria-label')).toBe('Visto: senior A');
    expect(box('senior-a').checked).toBe(false);
  });

  it('updates the bar, the counters and the announcement', async () => {
    await load();

    await mark('senior-a');

    expect(box('senior-a').checked).toBe(true);
    expect(count()).toBe('1 / 2');
    expect(bar().getAttribute('aria-valuenow')).toBe('50');
    expect(bar().getAttribute('aria-valuetext')).toBe('1 de 2 conceptos vistos');
    expect(seen('senior')).toBe('1 de 2 vistos');
    expect(announcement()).toBe('Ruta Senior: 1 de 2 conceptos vistos.');

    await mark('senior-a');
    expect(count()).toBe('0 / 2');
  });

  it('remembers it in this browser', async () => {
    await load();
    await mark('senior-b');

    await load();

    expect(stored()).toEqual(['senior-b']);
    expect(box('senior-b').checked).toBe(true);
    expect(count()).toBe('1 / 2');
    // Restoring is not news.
    expect(announcement()).toBe('');
  });

  it('shows the result when the route is finished', async () => {
    await load();
    await mark('senior-a');
    expect(completion()).toBe('');

    await mark('senior-b');

    expect(completion()).toContain('Completaste la ruta Senior');
    expect(completion()).toContain('2 conceptos');
    expect(panel().querySelector('[data-completion]')!.getAttribute('role')).toBe('status');
  });

  it('says it was the last route after master', async () => {
    await load('?nivel=master');
    await mark('master-a');
    await mark('master-b');

    expect(completion('master')).toContain('última ruta');
  });

  it.each([
    ['corrupt', '{oops'],
    ['of another version', '{"version":9,"done":["senior-a"]}'],
    ['stale', '{"version":1,"done":["removed-concept",7]}'],
  ])('starts clean when the stored value is %s', async (_name, value) => {
    window.localStorage.setItem(PROGRESS_KEY, value);

    await load();

    expect(count()).toBe('0 / 2');
    await mark('senior-a');
    expect(count()).toBe('1 / 2');
    expect(stored()).toContain('senior-a');
  });

  it('works while the storage is blocked', async () => {
    await load();
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('blocked');
    });

    await mark('senior-a');
    await mark('senior-b');

    expect(count()).toBe('2 / 2');
  });

  it('keeps the marks that could not be saved', async () => {
    await load();
    // A spy on the storage itself outlives the test in this DOM.
    vi.spyOn(window, 'localStorage', 'get').mockReturnValue({
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    } as unknown as Storage);

    await mark('senior-a');
    await mark('senior-b');

    expect(count()).toBe('2 / 2');
  });

  it('follows the changes made in another tab, and never overwrites them', async () => {
    await load();
    window.localStorage.setItem(PROGRESS_KEY, '{"version":1,"done":["junior-a"]}');

    await mark('senior-a');
    expect(stored()).toEqual(['junior-a', 'senior-a']);

    window.localStorage.setItem(PROGRESS_KEY, '{"version":1,"done":["senior-b"]}');
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: PROGRESS_KEY }));
    });
    expect(box('senior-b').checked).toBe(true);
    expect(box('senior-a').checked).toBe(false);
  });
});
