// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SEARCH_INDEX_URL, type SearchEntry } from '../../lib/site-search';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const entries: SearchEntry[] = ['Caché', 'Colas'].map((title) => ({
  kind: 'concept',
  title,
  description: 'About',
  level: 'junior',
  area: 'Arquitectura',
  href: `/conceptos/${title}`,
}));

let dialogModule: typeof import('./search-dialog');
let fetchIndex: ReturnType<typeof vi.fn>;
let navigate: ReturnType<typeof vi.fn>;
let errors: unknown[];
let opener: HTMLButtonElement;

beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.resetModules();
  errors = [];
  vi.spyOn(console, 'error').mockImplementation((...args) => void errors.push(args));
  document.body.innerHTML = '<button id="opener">Buscar</button>';
  opener = document.querySelector('button')!;
  dialogModule = await import('./search-dialog');
  fetchIndex = vi.fn(async () => ({ ok: true, json: async () => entries }));
  navigate = vi.fn();
});

afterEach(async () => {
  await act(async () => dialogModule.disposeSearchDialog());
  vi.restoreAllMocks();
  expect(errors).toEqual([]);
});

const toggle = (from: HTMLElement | null = opener) =>
  act(() =>
    dialogModule.toggleSearchDialog(from, {
      fetchIndex: fetchIndex as never,
      navigate: navigate as never,
    }),
  );
const dialog = () => document.querySelector('dialog');
const isOpen = () => dialog()?.open === true;
const input = () => dialog()!.querySelector('input')!;
const press = async (key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });

  await act(async () => {
    document.activeElement!.dispatchEvent(event);
  });

  return event;
};
/**
 * What a browser dispatches when the button goes down on one element and up on
 * another: the click lands on their closest common ancestor.
 */
const pointer = (down: Element, up: Element) =>
  act(async () => {
    const ancestor = down.contains(up) ? down : up.contains(down) ? up : dialog()!;
    down.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    up.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
    ancestor.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
const type = (value: string) =>
  act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input(), value);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });

describe('search dialog', () => {
  it('opens as a named modal dialog with the input focused', async () => {
    const modal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');

    await toggle();

    expect(modal).toHaveBeenCalled();
    expect(isOpen()).toBe(true);
    expect(dialog()!.getAttribute('aria-label')).toBe('Buscar en Dev Atlas');
    expect(document.activeElement).toBe(input());
    expect(dialog()!.querySelectorAll('[role="option"]')).toHaveLength(2);
    expect(fetchIndex).toHaveBeenCalledExactlyOnceWith(SEARCH_INDEX_URL, {
      signal: expect.any(AbortSignal),
    });
  });

  it.each([
    ['the shortcut again', () => toggle()],
    ['Escape', () => press('Escape')],
    [
      'the close button',
      () =>
        act(async () =>
          dialog()!
            .querySelector<HTMLButtonElement>('button[aria-label="Esc: cerrar búsqueda"]')!
            .click(),
        ),
    ],
    ['a click outside', () => pointer(dialog()!, dialog()!)],
    [
      'the browser',
      () =>
        act(async () => {
          dialog()!.dispatchEvent(new Event('cancel', { cancelable: true }));
        }),
    ],
  ])('closes with %s and gives the focus back', async (_name, close) => {
    opener.focus();
    await toggle();

    await close();

    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('stays open after a click inside', async () => {
    await toggle();

    await act(async () => input().click());

    expect(isOpen()).toBe(true);
  });

  it.each<[string, () => [Element, Element]]>([
    ['from the input to the backdrop', () => [input(), dialog()!]],
    ['from the backdrop to the input', () => [dialog()!, input()]],
  ])('stays open after a drag %s', async (_name, ends) => {
    await toggle();

    await pointer(...ends());

    expect(isOpen()).toBe(true);
  });

  it('still closes with a click outside after a drag', async () => {
    await toggle();
    await pointer(input(), dialog()!);

    await pointer(dialog()!, dialog()!);

    expect(isOpen()).toBe(false);
  });

  it('keeps the Tab key inside', async () => {
    await toggle();
    const stops = [
      ...dialog()!.querySelectorAll<HTMLElement>('input, button, a[href]:not([tabindex="-1"])'),
    ];
    const first = stops[0]!;
    const last = stops.at(-1)!;

    last.focus();
    expect((await press('Tab')).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    expect((await press('Tab', { shiftKey: true })).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);
  });

  it('starts empty each time and fetches the index only once', async () => {
    await toggle();
    await type('cola');
    await toggle();

    await toggle();

    expect(input().value).toBe('');
    expect(document.querySelectorAll('dialog')).toHaveLength(1);
    expect(fetchIndex).toHaveBeenCalledTimes(1);
  });

  it('closes and navigates to a chosen result, leaving the focus to the new page', async () => {
    opener.focus();
    await toggle();

    await press('Enter');

    expect(isOpen()).toBe(false);
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/conceptos/Caché');
    expect(document.activeElement).not.toBe(opener);
  });

  /** Settles only when the request is aborted, like a real stalled one. */
  const stalled = (signal: AbortSignal) =>
    new Promise<never>((_resolve, reject) =>
      signal.addEventListener('abort', () => reject(new Error('aborted'))),
    );
  type Init = { signal: AbortSignal };

  it.each([
    ['answer', (_url: string, { signal }: Init) => stalled(signal)],
    [
      'body',
      async (_url: string, { signal }: Init) => ({ ok: true, json: () => stalled(signal) }),
    ],
  ])('gives up on a request whose %s never arrives, and asks again', async (_name, request) => {
    vi.useFakeTimers();
    fetchIndex.mockImplementationOnce(request);
    const outcome = vi.fn();
    void dialogModule.toggleSearchDialog(opener, { fetchIndex: fetchIndex as never }).then(
      () => outcome('opened'),
      () => outcome('failed'),
    );

    await vi.advanceTimersByTimeAsync(4_999);
    expect(outcome).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(outcome).toHaveBeenCalledExactlyOnceWith('failed');
    expect(isOpen()).toBe(false);
    vi.useRealTimers();

    await toggle();
    expect(isOpen()).toBe(true);
    expect(fetchIndex).toHaveBeenCalledTimes(2);
  });

  it('shows nothing when the attempt was cancelled while the index loaded', async () => {
    const attempt = new AbortController();
    let arrive!: () => void;
    fetchIndex.mockImplementationOnce(
      () =>
        new Promise((resolve) => (arrive = () => resolve({ ok: true, json: async () => entries }))),
    );
    const opening = dialogModule.toggleSearchDialog(opener, {
      fetchIndex: fetchIndex as never,
      signal: attempt.signal,
    });

    attempt.abort();
    await act(async () => {
      arrive();
      await opening;
    });

    expect(isOpen()).toBe(false);
  });

  it.each([
    ['rejects', async () => Promise.reject(new Error('offline'))],
    ['answers an error', async () => ({ ok: false, json: async () => [] })],
    ['answers something else', async () => ({ ok: true, json: async () => ({}) })],
  ])('fails when the request %s, and tries again later', async (_name, failure) => {
    fetchIndex.mockImplementationOnce(failure);

    await expect(toggle()).rejects.toThrow();
    expect(isOpen()).toBe(false);

    await toggle();
    expect(isOpen()).toBe(true);
  });
});
