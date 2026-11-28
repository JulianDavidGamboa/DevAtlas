// Concepts the reader marked as seen, kept in the browser.
import type { Route } from './routes';
import { readStored, writeStored, type StorageGetter } from './storage';

export const PROGRESS_KEY = 'dev-atlas:routes';
const STORAGE_VERSION = 1;

export interface RouteProgress {
  seen: number;
  total: number;
  percent: number;
  complete: boolean;
}

/** `undefined` when the storage is blocked or holds something unreadable. */
export function readProgress(getStorage: StorageGetter<'getItem'>): string[] | undefined {
  const stored = readStored(getStorage, PROGRESS_KEY);
  if (!stored) return undefined;
  if (stored.value === undefined) return [];

  const { version, done } = (stored.value ?? {}) as Record<string, unknown>;
  if (version !== STORAGE_VERSION || !Array.isArray(done)) return undefined;

  return [...new Set(done.filter((slug): slug is string => typeof slug === 'string'))];
}

export function writeProgress(
  getStorage: StorageGetter<'setItem'>,
  done: readonly string[],
): boolean {
  return writeStored(getStorage, PROGRESS_KEY, { version: STORAGE_VERSION, done });
}

export function setConceptDone(done: readonly string[], slug: string, value: boolean): string[] {
  if (!value) return done.filter((item) => item !== slug);

  return done.includes(slug) ? [...done] : [...done, slug];
}

/** Only the listed concepts count, so removed ones never inflate it. */
export function getSlugProgress(
  concepts: readonly { slug: string }[],
  done: ReadonlySet<string>,
): RouteProgress {
  const total = concepts.length;
  const seen = concepts.filter((concept) => done.has(concept.slug)).length;

  return {
    seen,
    total,
    percent: total === 0 ? 0 : Math.round((seen / total) * 100),
    complete: total > 0 && seen === total,
  };
}

export const getRouteProgress = (route: Route, done: ReadonlySet<string>): RouteProgress =>
  getSlugProgress(
    route.stages.flatMap((stage) => stage.concepts),
    done,
  );
