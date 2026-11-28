// Whether the reader paused the looping thumbnails of the cards (WCAG 2.2.2).
import { readStored, writeStored, type StorageGetter } from './storage';

export const THUMBNAILS_PAUSED_KEY = 'dev-atlas:thumbnails-paused';

export interface PausePreference {
  isPaused(): boolean;
  setPaused(paused: boolean): void;
  /** Returns a function that stops listening. */
  subscribe(listener: () => void): () => void;
}

export function createPausePreference(
  getStorage: StorageGetter<'getItem' | 'setItem'>,
): PausePreference {
  const listeners = new Set<() => void>();
  // Read on first use, and kept so it holds even when storage refuses to.
  let paused: boolean | undefined;

  return {
    isPaused: () => (paused ??= readStored(getStorage, THUMBNAILS_PAUSED_KEY)?.value === true),
    setPaused(next) {
      paused = next;
      writeStored(getStorage, THUMBNAILS_PAUSED_KEY, next);
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
  };
}
