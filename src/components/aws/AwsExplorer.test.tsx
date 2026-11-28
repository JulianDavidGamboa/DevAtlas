// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildAwsCatalog } from '../../lib/aws-catalog';
import { PROGRESS_KEY } from '../../lib/route-progress';
import { awsEntry, SYNTHETIC_EXAM } from '../../tests/aws-fixtures';
import { createBrowser } from '../../tests/island';
import AwsExplorer from './AwsExplorer';

const catalog = (aws: Parameters<typeof buildAwsCatalog>[0]['aws']) =>
  buildAwsCatalog({ aws, concepts: [], exam: SYNTHETIC_EXAM });

// Two concepts in the first domain; the first also covers a skill of the second.
const written = catalog([
  awsEntry('a', { skills: ['1.1.1', '2.1.1'] }),
  awsEntry('b', { skills: ['1.2.1'] }),
]);
const empty = catalog([]);

let browser: ReturnType<typeof createBrowser>;

async function load({ domains, coverage } = written) {
  browser?.unmount();
  browser?.container.remove();
  browser = createBrowser();
  // The observer of the harness reports no target, which the cards need.
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  await browser.hydrate(<AwsExplorer domains={domains} coverage={coverage} />);
}

beforeEach(() => window.localStorage.clear());

afterEach(() => {
  browser.cleanup();
  browser = undefined as never;
});

const text = (node: Element) => node.textContent!.replace(/\s+/g, ' ').trim();
const row = (domain: number) => browser.find(`[data-domain-progress="${domain}"]`);
const count = (domain: number) => row(domain).querySelector('[data-progress-count]')?.textContent;
const bar = (domain: number) => row(domain).querySelector('[role="progressbar"]');
const box = (slug: string) => browser.find<HTMLInputElement>(`input[data-concept="${slug}"]`);
const mark = (slug: string) => act(async () => box(slug).click());
const announcement = () => browser.find('[data-announcement]').textContent;
const stored = () => JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!).done;

describe('the section without concepts', () => {
  it('still shows each domain with its weight, tasks and skills', async () => {
    await load(empty);

    expect(text(browser.find('[data-coverage]'))).toBe('Habilidades cubiertas: 0 de 4');
    expect(text(row(1))).toContain('Primer dominio');
    expect(text(row(1))).toContain('60 % del examen');
    expect(browser.findAll('h3').map(text)).toEqual([
      'Tarea 1.1 · Primera tarea',
      'Tarea 1.2 · Segunda tarea',
      'Tarea 2.1 · Tercera tarea',
    ]);
    const [skills] = browser.findAll('details');
    expect(text(skills!.querySelector('summary')!)).toBe('Habilidades del examen (2)');
    expect([...skills!.querySelectorAll('li')].map(text)).toEqual([
      '1.1.1 Habilidad uno',
      '1.1.2 Habilidad dos',
    ]);
    // Collapsed: the list is there for whoever wants it.
    expect(skills!.hasAttribute('open')).toBe(false);
  });

  it('says so instead of showing progress, cards or a dead control', async () => {
    await load(empty);

    expect(text(browser.find('[data-empty]'))).toBe(
      'Todavía no hay conceptos publicados. Mientras tanto, puedes consultar el temario del examen por dominios, tareas y habilidades.',
    );
    expect(text(row(1))).toContain('Sin conceptos publicados');
    expect(browser.findAll('[role="progressbar"]')).toEqual([]);
    expect(browser.findAll('input, button')).toEqual([]);
  });
});

describe('the section with concepts', () => {
  it('links each progress row to the section of its domain', async () => {
    await load();

    for (const domain of [1, 2]) {
      const link = row(domain).querySelector('a')!;
      expect(link.getAttribute('href')).toBe(`#dominio-${domain}`);
      expect(browser.find(`#dominio-${domain}`).tagName).toBe('SECTION');
    }
  });

  it('shows the published concepts under their primary task', async () => {
    await load();

    expect(browser.findAll('[data-empty]')).toEqual([]);
    expect(
      browser.findAll('[data-task]').map((task) => [
        task.getAttribute('data-task'),
        [...task.querySelectorAll('[data-concept-item] a')].map((link) =>
          link.getAttribute('href'),
        ),
      ]),
    ).toEqual([
      ['1.1', ['/aws/a']],
      ['1.2', ['/aws/b']],
      ['2.1', []],
    ]);
    expect(text(browser.find('[data-concept-item] a'))).toContain('Dominio 1');
    expect(browser.findAll('[data-concept-item] h4')).toHaveLength(2);
  });

  it('counts a concept only for its primary domain', async () => {
    await load();

    expect(count(1)).toBe('0 de 2 vistos');
    // It covers a skill of this domain, but none is placed here.
    expect(count(2)).toBeUndefined();
    expect(bar(2)).toBeNull();
    expect(text(row(2))).toContain('Sin conceptos publicados');
    expect(text(browser.find('[data-coverage]'))).toBe('Habilidades cubiertas: 3 de 4');
  });

  it('labels each checkbox with its concept', async () => {
    await load();

    expect(box('a').type).toBe('checkbox');
    expect(box('a').getAttribute('aria-label')).toBe('Visto: Concepto AWS a');
    expect(text(box('a').closest('label')!)).toBe('Visto');
  });

  it('updates the bar, the counter and the announcement', async () => {
    await load();

    await mark('a');

    expect(box('a').checked).toBe(true);
    expect(count(1)).toBe('1 de 2 vistos');
    expect(bar(1)!.getAttribute('aria-valuenow')).toBe('50');
    expect(bar(1)!.getAttribute('aria-valuetext')).toBe('1 de 2 conceptos vistos');
    expect(bar(1)!.getAttribute('aria-label')).toBe('Avance en Primer dominio');
    expect(announcement()).toBe('Dominio 1: 1 de 2 conceptos vistos.');
    expect(browser.find('[data-announcement]').getAttribute('role')).toBe('status');
    expect(stored()).toEqual(['a']);

    await mark('a');
    expect(count(1)).toBe('0 de 2 vistos');
    expect(stored()).toEqual([]);
  });

  // The routes keep their marks under the same key.
  it('restores the saved marks and keeps those of other pages', async () => {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify({ version: 1, done: ['otro', 'b'] }));

    await load();
    expect(box('b').checked).toBe(true);
    expect(count(1)).toBe('1 de 2 vistos');

    await mark('a');
    expect(stored()).toEqual(['otro', 'b', 'a']);
  });

  it('offers to pause the card animations', async () => {
    await load();

    await browser.click('Pausar animaciones de tarjetas');

    expect(browser.button('Reanudar animaciones de tarjetas')).toBeTruthy();
  });

  it('marks every control that needs scripting', async () => {
    await load();

    const controls = browser.findAll('input, button, [role="progressbar"]');
    expect(controls.length).toBeGreaterThan(3);
    expect(controls.filter((node) => !node.closest('[data-requires-js]'))).toEqual([]);
  });
});
