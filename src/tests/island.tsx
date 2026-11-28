// Hydrates a React island over its server markup, with the browser APIs that the
// diagrams depend on under the control of the test. Needs a DOM environment.
import { act, type ReactElement } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { expect, vi } from 'vitest';
import { createFakeClock } from '../lib/diagram/engine.fakes';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

export function createBrowser({ reducedMotion = false } = {}) {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const clock = createFakeClock();
  const observers: { disconnected: boolean }[] = [];
  const errors: unknown[] = [];
  const motionListeners = new Set<() => void>();
  const motion = {
    matches: reducedMotion,
    addEventListener: (_type: string, listener: () => void) => {
      motionListeners.add(listener);
    },
    removeEventListener: (_type: string, listener: () => void) => {
      motionListeners.delete(listener);
    },
  };

  vi.spyOn(console, 'error').mockImplementation((...args) => {
    errors.push(args);
  });
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(
    (callback) => clock.request(callback) as never,
  );
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((handle) =>
    clock.cancel(handle as unknown as number),
  );
  vi.spyOn(window, 'matchMedia').mockImplementation(() => motion as never);
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      disconnected = false;

      constructor(private notify: (entries: object[]) => void) {
        observers.push(this);
      }

      observe() {
        this.notify([{ isIntersecting: true }]);
      }

      disconnect() {
        this.disconnected = true;
      }
    },
  );

  let root: Root | undefined;
  const container = document.createElement('div');
  document.body.append(container);

  const find = <T extends Element = HTMLElement>(selector: string) => {
    const found = container.querySelector<T>(selector);
    if (!found) throw new Error(`Nothing matches ${selector}`);

    return found;
  };
  const findAll = <T extends Element = HTMLElement>(selector: string) => [
    ...container.querySelectorAll<T>(selector),
  ];

  /** A button by its accessible name: its label or its text. */
  const button = (name: string) => {
    const found = findAll<HTMLButtonElement>('button').find(
      (node) => (node.getAttribute('aria-label') ?? node.textContent?.trim()) === name,
    );
    if (!found) throw new Error(`No button "${name}"`);

    return found;
  };

  return {
    clock,
    container,
    observers,
    motionListeners,
    find,
    findAll,
    button,
    async hydrate(element: ReactElement) {
      container.innerHTML = renderToString(element);
      await act(async () => {
        root = hydrateRoot(container, element, {
          onRecoverableError: (error) => errors.push(error),
        });
      });
    },
    click: (name: string) => act(async () => button(name).click()),
    run: (frames: number) => act(async () => clock.run(frames)),
    async prefer(reduced: boolean) {
      motion.matches = reduced;
      await act(async () => motionListeners.forEach((listener) => listener()));
    },
    unmount() {
      act(() => root?.unmount());
      root = undefined;
    },
    /** Call after each test: React must not have complained. */
    cleanup() {
      act(() => root?.unmount());
      root = undefined;
      container.remove();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      expect(errors).toEqual([]);
    },
  };
}
