// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COPY_FEEDBACK_MS, bindCopyButton } from './copy-button';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function setup(writeText: (text: string) => Promise<void>) {
  const button = document.createElement('button');
  button.textContent = 'Copiar código';
  const status = document.createElement('span');
  const written: string[] = [];

  bindCopyButton({
    button,
    status,
    getText: () => 'const a = 1;\n',
    getClipboard: () => ({
      writeText: (text) => {
        written.push(text);

        return writeText(text);
      },
    }),
  });

  return {
    written,
    label: () => button.textContent,
    announced: () => status.textContent,
    async click() {
      button.click();
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

const works = () => Promise.resolve();

describe('bindCopyButton', () => {
  it('copies the exact text and says so', async () => {
    const copy = setup(works);

    await copy.click();

    expect(copy.written).toEqual(['const a = 1;\n']);
    expect(copy.label()).toBe('Copiado');
    expect(copy.announced()).toBe('Código copiado');
  });

  it('goes back to its label afterwards', async () => {
    const copy = setup(works);
    await copy.click();

    await vi.advanceTimersByTimeAsync(COPY_FEEDBACK_MS);

    expect(copy.label()).toBe('Copiar código');
    expect(copy.announced()).toBe('');
  });

  it('restarts the countdown on a second click', async () => {
    const copy = setup(works);
    await copy.click();
    await vi.advanceTimersByTimeAsync(COPY_FEEDBACK_MS - 100);
    await copy.click();

    await vi.advanceTimersByTimeAsync(200);

    expect(copy.label()).toBe('Copiado');
  });

  it('admits when the browser refuses to copy', async () => {
    const copy = setup(() => Promise.reject(new Error('NotAllowedError')));

    await copy.click();

    expect(copy.label()).toBe('No se pudo copiar');
    expect(copy.announced()).toContain('No se pudo copiar');
  });

  it('copes with a browser without clipboard access', async () => {
    const button = document.createElement('button');
    button.textContent = 'Copiar código';
    bindCopyButton({
      button,
      status: document.createElement('span'),
      getText: () => 'x',
      getClipboard: () => undefined as never,
    });

    button.click();
    await vi.advanceTimersByTimeAsync(0);

    expect(button.textContent).toBe('No se pudo copiar');
  });
});
