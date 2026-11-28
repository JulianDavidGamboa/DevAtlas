import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPausePreference } from '../../lib/pause-preference';
import { bindThumbnailMotion } from '../../lib/thumbnail-motion';

/**
 * Animates the thumbnails inside the returned ref while they are visible and the
 * reader has not paused them.
 */
export function useThumbnailMotion<Container extends HTMLElement>() {
  const containerRef = useRef<Container>(null);
  // The storage is only read in the browser, once the page asks for the value.
  const [preference] = useState(() => createPausePreference(() => window.localStorage));
  const paused = useSyncExternalStore(preference.subscribe, preference.isPaused, () => false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !('IntersectionObserver' in window)) return;

    return bindThumbnailMotion<Element>({
      elements: [...container.querySelectorAll('[data-thumbnail]')],
      page: document,
      preference,
      createObserver: (callback) => new IntersectionObserver(callback),
    });
  }, [preference]);

  return { containerRef, paused, togglePaused: () => preference.setPaused(!paused) };
}
