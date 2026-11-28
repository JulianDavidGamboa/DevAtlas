// Seen concepts, shared with the other tabs and kept while storage allows it.
import { useEffect, useRef, useState } from 'react';
import {
  PROGRESS_KEY,
  readProgress,
  setConceptDone,
  writeProgress,
} from '../../lib/route-progress';

const storage = () => window.localStorage;

export function useRouteProgress() {
  const [done, setDone] = useState<readonly string[]>([]);
  const latest = useRef(done);
  /** Set when the last change could not be saved: memory is then ahead. */
  const unsaved = useRef(false);

  const apply = (next: readonly string[]) => {
    latest.current = next;
    setDone(next);
  };

  useEffect(() => {
    const reload = () => {
      const stored = readProgress(storage);
      if (stored && !unsaved.current) apply(stored);
    };
    const onStorage = (event: StorageEvent) => {
      // A null key means that the whole storage was cleared.
      if (event.key === PROGRESS_KEY || event.key === null) reload();
    };

    reload();
    window.addEventListener('storage', onStorage);
    // A page restored by the back button may be behind.
    window.addEventListener('pageshow', reload);

    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', reload);
    };
  }, []);

  /** Applies a mark on top of the stored ones, and returns the result. */
  const mark = (slug: string, value: boolean) => {
    const base = (!unsaved.current && readProgress(storage)) || latest.current;
    const next = setConceptDone(base, slug, value);
    unsaved.current = !writeProgress(storage, next);
    apply(next);

    return next;
  };

  return [done, mark] as const;
}
