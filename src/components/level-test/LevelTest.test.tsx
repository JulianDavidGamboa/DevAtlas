// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVEL_TEST_KEY, type TestQuestion } from '../../lib/level-test';
import { LEVEL_IDS, getLevel } from '../../lib/levels';
import { createBrowser } from '../../tests/island';
import LevelTest from './LevelTest';

const questions: TestQuestion[] = LEVEL_IDS.flatMap((level, index) =>
  [0, 1].map((n) => ({
    id: `${level}-${n}`,
    level,
    topic: 'Web',
    q: `Question ${index * 2 + n + 1}`,
    options: ['Right', 'Wrong'],
    answer: 0,
  })),
);
const routes = LEVEL_IDS.map((level) => ({
  level,
  recommendation: `Advice for ${getLevel(level).name}.`,
  perfectRecommendation: level === 'master' ? 'Everything right.' : undefined,
}));

let browser: ReturnType<typeof createBrowser>;

async function load() {
  browser?.unmount();
  browser?.container.remove();
  browser = createBrowser();
  await browser.hydrate(<LevelTest questions={questions} routes={routes} />);
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  browser.cleanup();
  browser = undefined as never;
});

const radios = () => browser.findAll<HTMLButtonElement>('[role="radio"]');
const radio = (text: string) => {
  const found = radios().find(
    (node) => node.querySelector('[data-option-text]')?.textContent === text,
  );
  if (!found) throw new Error(`No option ${text}`);

  return found;
};
const pick = (text: string) => act(async () => radio(text).click());
const press = (key: string) =>
  act(async () => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
  });
const question = () => browser.find('[data-question]').textContent;
const position = () => browser.find('[data-position]').textContent;
const checked = () => radios().map((node) => node.getAttribute('aria-checked'));
const tabStops = () => radios().map((node) => node.tabIndex);
const next = () => browser.find<HTMLButtonElement>('[data-next]');
const answer = async (text: string) => {
  await pick(text);
  await act(async () => next().click());
};
/** Answers every question, wrong on the given ones (counting from 1). */
const finish = async (wrong: number[] = []) => {
  await browser.click('Empezar el test');
  for (let n = 1; n <= questions.length; n += 1) {
    await answer(wrong.includes(n) ? 'Wrong' : 'Right');
  }
};
const heading = () => browser.find('[data-result] h1').textContent;
const scores = () =>
  browser.findAll('[data-level-score]').map((node) => node.querySelector('[data-score]')!.textContent);
const announcement = () => browser.find('[data-announcement]').textContent;

describe('introduction', () => {
  it('explains the test, including that the result stays in the browser', async () => {
    await load();

    expect(browser.find('h1').textContent).toBe('¿Por dónde empiezo?');
    expect(browser.container.textContent).toContain('10 preguntas');
    expect(browser.container.textContent).toContain('solo en este navegador');
    expect(browser.container.textContent).not.toContain('ni se guarda nada');
  });
});

describe('answering', () => {
  it('shows one question with its options and "No lo sé"', async () => {
    await load();

    await browser.click('Empezar el test');

    expect(position()).toBe('Pregunta 1 de 10');
    expect(question()).toBe('Question 1');
    expect(document.activeElement).toBe(browser.find('[data-question]'));
    expect(radios().map((node) => node.querySelector('[data-option-text]')!.textContent)).toEqual(
      ['Right', 'Wrong', 'No lo sé'],
    );
    const group = browser.find('[role="radiogroup"]');
    expect(browser.find(`#${group.getAttribute('aria-labelledby')}`).textContent).toBe(
      'Question 1',
    );
    expect(browser.find('h1').textContent).toBe('Test de nivel');
    expect(announcement()).toBe('Pregunta 1 de 10');
  });

  it('is a radio group with one tab stop', async () => {
    await load();
    await browser.click('Empezar el test');
    expect(checked()).toEqual(['false', 'false', 'false']);
    expect(tabStops()).toEqual([0, -1, -1]);

    await pick('Wrong');

    expect(checked()).toEqual(['false', 'true', 'false']);
    expect(tabStops()).toEqual([-1, 0, -1]);
  });

  it.each([
    ['ArrowDown', 1],
    ['ArrowRight', 1],
    ['ArrowUp', 2],
    ['ArrowLeft', 2],
    ['End', 2],
  ])('selects with %s', async (key, index) => {
    await load();
    await browser.click('Empezar el test');
    radios()[0]!.focus();

    await press(key);

    expect(checked()[index]).toBe('true');
    expect(document.activeElement).toBe(radios()[index]);
  });

  it('does not advance until there is an answer', async () => {
    await load();
    await browser.click('Empezar el test');
    expect(next().getAttribute('aria-disabled')).toBe('true');
    expect(next().textContent).toBe('Siguiente');

    await act(async () => next().click());

    expect(question()).toBe('Question 1');
  });

  it('goes back to change an answer', async () => {
    await load();
    await browser.click('Empezar el test');
    expect(browser.findAll('[data-back]')).toHaveLength(0);
    await answer('Wrong');
    expect(question()).toBe('Question 2');

    await browser.click('Anterior');

    expect(question()).toBe('Question 1');
    expect(checked()).toEqual(['false', 'true', 'false']);
    expect(document.activeElement).toBe(browser.find('[data-question]'));
  });
});

describe('result', () => {
  it('recommends a route and shows the score of every level', async () => {
    await load();

    await finish([3, 9]);

    expect(heading()).toBe('Empieza por la ruta Junior');
    expect(browser.container.textContent).toContain('Advice for Junior.');
    expect(browser.container.textContent).toContain('8 de 10');
    expect(scores()).toEqual(['2/2', '1/2', '2/2', '2/2', '1/2']);
    const link = browser.find('a[data-recommended]');
    expect(link.getAttribute('href')).toBe('/rutas?nivel=junior');
    expect(link.textContent).toBe('Ver la ruta Junior');
    expect(document.activeElement).toBe(browser.find('[data-result] h1'));
    expect(announcement()).toBe('Resultado: 8 de 10. Ruta recomendada: Junior.');
  });

  it('only claims a perfect test when it was', async () => {
    await load();
    await finish([10]);
    expect(heading()).toBe('Empieza por la ruta Master');
    expect(browser.container.textContent).toContain('Advice for Master.');

    await browser.click('Repetir el test');
    await finish();

    expect(browser.container.textContent).toContain('Everything right.');
  });

  it('starts over', async () => {
    await load();
    await finish();

    await browser.click('Repetir el test');

    expect(browser.find('h1').textContent).toBe('¿Por dónde empiezo?');
    expect(document.activeElement).toBe(browser.find('h1'));
    await load();
    expect(browser.findAll('[data-result]')).toHaveLength(0);
  });
});

describe('stored progress', () => {
  it('keeps the result', async () => {
    await load();
    await finish([1]);

    await load();

    expect(heading()).toBe('Empieza por la ruta Trainee');
    expect(announcement()).toBe('');
    // Restoring never moves the focus.
    expect(document.activeElement).toBe(document.body);
  });

  it('resumes where the reader left', async () => {
    await load();
    await browser.click('Empezar el test');
    await answer('Right');

    await load();

    expect(position()).toBe('Pregunta 2 de 10');
  });

  it('starts clean with a corrupt value', async () => {
    window.localStorage.setItem(LEVEL_TEST_KEY, '{oops');

    await load();

    expect(browser.find('h1').textContent).toBe('¿Por dónde empiezo?');
  });

  it('works while the storage is blocked', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('blocked');
    });
    await load();

    await finish();

    expect(heading()).toBe('Empieza por la ruta Master');
  });
});
