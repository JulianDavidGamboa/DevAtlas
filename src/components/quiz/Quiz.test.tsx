// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QUIZ_STORAGE_PREFIX } from '../../lib/quiz';
import { createBrowser } from '../../tests/island';
import Quiz from './Quiz';

const questions = [
  { q: 'First?', options: ['Wrong', 'Right'], answer: 1, explain: 'First explanation.' },
  { q: 'Second?', options: ['Right', 'Wrong'], answer: 0, explain: 'Second explanation.' },
];
const element = (
  <Quiz
    slug="cache"
    questions={questions}
    messages={{ perfect: 'Perfect.', good: 'Good.', retry: 'Retry.' }}
    next={{ href: '/rutas', label: 'Seguir con la ruta Senior' }}
  />
);

let browser: ReturnType<typeof createBrowser>;

async function load() {
  browser?.unmount();
  browser?.container.remove();
  browser = createBrowser();
  await browser.hydrate(element);
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  browser.cleanup();
  browser = undefined as never;
});

/** Options are identified by their text, without the letter in front. */
const option = (text: string) => {
  const found = browser
    .findAll<HTMLButtonElement>('[data-options] button')
    .find((node) => node.querySelector('[data-option-text]')?.textContent === text);
  if (!found) throw new Error(`No option ${text}`);

  return found;
};
const pick = (text: string) => act(async () => option(text).click());
const question = () => browser.find('[data-question]').textContent;
const progress = () => browser.find('[data-progress]').textContent;
const status = () => browser.find('[role="status"]').textContent;
const marks = () =>
  browser.findAll('[data-options] [data-mark]').map((node) => node.textContent);

describe('answering', () => {
  it('starts on the first question with an empty live region', async () => {
    await load();

    expect(progress()).toBe('Pregunta 1 de 2');
    expect(question()).toBe('First?');
    expect(marks()).toEqual(['A', 'B']);
    expect(status()).toBe('');
    const group = browser.find('[data-options]');
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-label')).toBe('Opciones de respuesta');
  });

  it('confirms a right answer in the live region', async () => {
    await load();

    await pick('Right');

    expect(status()).toBe('Correcto. First explanation.');
    expect(marks()).toEqual(['A', '✓']);
    expect(option('Right').textContent).toContain('respuesta correcta');
  });

  it('explains a wrong answer and shows the right one', async () => {
    await load();

    await pick('Wrong');

    expect(status()).toBe('No exactamente. First explanation.');
    expect(marks()).toEqual(['✕', '✓']);
    expect(option('Wrong').textContent).toContain('tu respuesta, incorrecta');
  });

  it('locks the options without removing them from the tab order', async () => {
    await load();
    await pick('Wrong');

    await pick('Right');

    expect(status()).toContain('No exactamente.');
    expect(option('Right').getAttribute('aria-disabled')).toBe('true');
    expect(option('Right').disabled).toBe(false);
  });

  it('moves the focus along with the questions and the result', async () => {
    await load();
    await pick('Right');

    await browser.click('Siguiente pregunta');
    expect(progress()).toBe('Pregunta 2 de 2');
    expect(document.activeElement).toBe(browser.find('[data-question]'));
    expect(status()).toBe('');

    await pick('Right');
    await browser.click('Ver resultado');

    expect(progress()).toBe('Resultado');
    expect(browser.find('[data-score]').textContent).toBe('2 de 2');
    expect(document.activeElement).toBe(browser.find('[data-result]'));
    expect(browser.container.textContent).toContain('Perfect.');
    expect(browser.find('a').getAttribute('href')).toBe('/rutas');
  });

  it('starts over on request', async () => {
    await load();
    await pick('Wrong');
    await browser.click('Siguiente pregunta');
    await pick('Wrong');
    await browser.click('Ver resultado');
    expect(browser.find('[data-score]').textContent).toBe('0 de 2');

    await browser.click('Repetir el quiz');

    expect(question()).toBe('First?');
    expect(document.activeElement).toBe(browser.find('[data-question]'));
  });
});

describe('progress', () => {
  it('survives leaving the page', async () => {
    await load();
    await pick('Right');
    await browser.click('Siguiente pregunta');

    await load();

    expect(progress()).toBe('Pregunta 2 de 2');
    // Restoring must not steal the focus.
    expect(document.activeElement).toBe(document.body);
  });

  it('keeps the result, and forgets it when starting over', async () => {
    await load();
    await pick('Right');
    await browser.click('Siguiente pregunta');
    await pick('Right');
    await browser.click('Ver resultado');

    await load();
    expect(browser.find('[data-score]').textContent).toBe('2 de 2');

    await browser.click('Repetir el quiz');
    await load();
    expect(progress()).toBe('Pregunta 1 de 2');
  });

  it('stores it under the key of the concept', async () => {
    await load();

    await pick('Right');

    expect(window.localStorage.getItem(`${QUIZ_STORAGE_PREFIX}cache`)).toContain('"answers":[1]');
  });

  it('works when the browser blocks storage', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    browser = createBrowser();
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    await browser.hydrate(element);

    await pick('Right');
    await browser.click('Siguiente pregunta');

    expect(progress()).toBe('Pregunta 2 de 2');
  });
});
