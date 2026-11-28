// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindSearchLauncher, isSearchShortcut } from './search-launcher';

let toggle: ReturnType<typeof vi.fn>;
let load: ReturnType<typeof vi.fn>;
let navigate: ReturnType<typeof vi.fn>;
let unbind: (() => void) | undefined;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(body = '') {
  document.body.innerHTML = `<a href="/buscar" data-search-trigger><span>Buscar</span></a>${body}`;
  toggle = vi.fn(async () => {});
  load = vi.fn(async () => ({ toggleSearchDialog: toggle }));
  navigate = vi.fn();
  unbind = bindSearchLauncher({ document, load: load as never, navigate: navigate as never });
}

const trigger = () => document.querySelector<HTMLElement>('[data-search-trigger]')!;
const press = (init: KeyboardEventInit = { ctrlKey: true }) => {
  const event = new KeyboardEvent('keydown', {
    key: 'k',
    bubbles: true,
    cancelable: true,
    ...init,
  });
  (document.activeElement ?? document.body).dispatchEvent(event);

  return event;
};
/** Returns whether the launcher cancelled the navigation of the link. */
const click = (init: MouseEventInit = {}) => {
  let prevented = false;
  // Records the outcome, then keeps the test page from navigating.
  const guard = (event: Event) => {
    prevented = event.defaultPrevented;
    event.preventDefault();
  };
  window.addEventListener('click', guard, { once: true });
  trigger()
    .querySelector('span')!
    .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));

  return prevented;
};

afterEach(() => {
  unbind?.();
  document.body.innerHTML = '';
  vi.useRealTimers();
});

/** What the launcher hands to the dialog so it can cancel the attempt. */
const attempt = { signal: expect.any(AbortSignal) };
const signalOf = () => (toggle.mock.calls[0]![1] as { signal: AbortSignal }).signal;
const never = () => new Promise<never>(() => {});

describe('search launcher', () => {
  it('loads nothing until the search is asked for', () => {
    setup();

    expect(load).not.toHaveBeenCalled();
    expect(trigger().getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('opens from the keyboard, remembering where the focus was', async () => {
    setup('<button>Other</button>');
    const button = document.querySelector('button')!;
    button.focus();

    const event = press({ metaKey: true });
    await settle();

    expect(event.defaultPrevented).toBe(true);
    expect(toggle).toHaveBeenCalledExactlyOnceWith(button, attempt);
  });

  it('opens from the header link instead of following it', async () => {
    setup();

    expect(click()).toBe(true);
    await settle();

    expect(toggle).toHaveBeenCalledExactlyOnceWith(trigger(), attempt);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }])(
    'leaves a modified click %j to the browser',
    async (init) => {
      setup();

      expect(click(init)).toBe(false);
      await settle();

      expect(load).not.toHaveBeenCalled();
    },
  );

  it('focuses the search of the page instead of covering it', async () => {
    setup('<div data-search-page><input value="cache" /></div>');
    const input = document.querySelector('input')!;

    press();
    await settle();

    expect(document.activeElement).toBe(input);
    expect(load).not.toHaveBeenCalled();
  });

  it('goes to the search page when the search cannot load', async () => {
    setup();
    load.mockRejectedValueOnce(new Error('offline'));

    press();
    await settle();

    expect(navigate).toHaveBeenCalledExactlyOnceWith('/buscar');

    press();
    await settle();
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['its code', () => load.mockImplementationOnce(never)],
    ['its index', () => toggle.mockImplementationOnce(never)],
  ])('goes to the search page when %s takes too long', async (_name, stall) => {
    vi.useFakeTimers();
    setup();
    stall();

    press();
    await vi.advanceTimersByTimeAsync(4_999);
    expect(navigate).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/buscar');
  });

  it('works again after giving up', async () => {
    vi.useFakeTimers();
    setup();
    load.mockImplementationOnce(never);
    press();
    await vi.advanceTimersByTimeAsync(5_000);

    press();
    await vi.advanceTimersByTimeAsync(0);

    expect(toggle).toHaveBeenCalledExactlyOnceWith(document.body, attempt);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('opens nothing when the code arrives after giving up', async () => {
    vi.useFakeTimers();
    setup();
    let arrive!: () => void;
    load.mockImplementationOnce(
      () => new Promise((resolve) => (arrive = () => resolve({ toggleSearchDialog: toggle }))),
    );
    press();
    await vi.advanceTimersByTimeAsync(5_000);

    arrive();
    await vi.advanceTimersByTimeAsync(0);

    expect(toggle).not.toHaveBeenCalled();
  });

  it('cancels the dialog it gave up on, and ignores its late failure', async () => {
    vi.useFakeTimers();
    setup();
    let fail!: (error: Error) => void;
    toggle.mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = reject)));
    press();
    await vi.advanceTimersByTimeAsync(0);
    expect(signalOf().aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(signalOf().aborted).toBe(true);

    fail(new Error('offline'));
    await vi.advanceTimersByTimeAsync(0);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('stays on the page once the search opened', async () => {
    vi.useFakeTimers();
    setup();

    press();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(toggle).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    expect(signalOf().aborted).toBe(false);
  });

  it('goes to the search page on a second shortcut while the first one loads', async () => {
    vi.useFakeTimers();
    setup();
    toggle.mockImplementationOnce(never);
    press();
    await vi.advanceTimersByTimeAsync(0);

    expect(press().defaultPrevented).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);

    expect(load).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/buscar');
    expect(signalOf().aborted).toBe(true);
  });

  it('follows the header link on a second click while the first one loads', async () => {
    vi.useFakeTimers();
    setup();
    toggle.mockImplementationOnce(never);
    expect(click()).toBe(true);
    await vi.advanceTimersByTimeAsync(0);

    expect(click()).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);

    // The browser follows the link by itself.
    expect(navigate).not.toHaveBeenCalled();
    expect(signalOf().aborted).toBe(true);
  });

  it('stops listening when unbound', async () => {
    setup();
    unbind!();

    press();
    await settle();

    expect(load).not.toHaveBeenCalled();
  });
});

describe('search shortcut', () => {
  const press = (changes: object) => ({
    key: 'k',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    ...changes,
  });

  it.each([{ ctrlKey: true }, { metaKey: true }, { ctrlKey: true, key: 'K' }])(
    'opens the search with %j',
    (changes) => {
      expect(isSearchShortcut(press(changes))).toBe(true);
    },
  );

  it.each([
    {},
    { ctrlKey: true, shiftKey: true },
    { ctrlKey: true, altKey: true },
    { ctrlKey: true, repeat: true },
    { ctrlKey: true, key: 'j' },
  ])('ignores %j', (changes) => {
    expect(isSearchShortcut(press(changes))).toBe(false);
  });
});
