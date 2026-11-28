// Connects an engine to the page: it runs only while the diagram is on screen in
// a visible tab, and follows the reduced motion preference.
import type { DiagramEngine } from './engine';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

type Engine = Pick<DiagramEngine, 'start' | 'stop' | 'setVisible' | 'setReducedMotion'>;

export interface DiagramPage {
  document: {
    readonly hidden: boolean;
    addEventListener(type: 'visibilitychange', listener: () => void): void;
    removeEventListener(type: 'visibilitychange', listener: () => void): void;
  };
  matchMedia(query: string): {
    readonly matches: boolean;
    addEventListener(type: 'change', listener: () => void): void;
    removeEventListener(type: 'change', listener: () => void): void;
  };
  /** Missing in browsers without IntersectionObserver. */
  createObserver?:
    | ((callback: (entries: readonly { isIntersecting: boolean }[]) => void) => {
        observe(element: Element): void;
        disconnect(): void;
      })
    | undefined;
}

export function browserPage(): DiagramPage {
  return {
    document,
    matchMedia: (query) => window.matchMedia(query),
    createObserver:
      'IntersectionObserver' in window
        ? (callback) => new IntersectionObserver(callback)
        : undefined,
  };
}

/** Starts the engine and returns the function that stops it and lets go. */
export function connectDiagram(
  engine: Engine,
  element: Element,
  page: DiagramPage = browserPage(),
): () => void {
  const motion = page.matchMedia(REDUCED_MOTION_QUERY);
  const onMotionChange = () => engine.setReducedMotion(motion.matches);
  let onScreen = page.createObserver === undefined;
  const updateVisibility = () => engine.setVisible(onScreen && !page.document.hidden);

  engine.start({ reducedMotion: motion.matches });
  updateVisibility();

  const observer = page.createObserver?.((entries) => {
    // Only the newest entry describes the current situation.
    onScreen = entries.at(-1)?.isIntersecting ?? onScreen;
    updateVisibility();
  });
  observer?.observe(element);
  page.document.addEventListener('visibilitychange', updateVisibility);
  motion.addEventListener('change', onMotionChange);

  return () => {
    observer?.disconnect();
    page.document.removeEventListener('visibilitychange', updateVisibility);
    motion.removeEventListener('change', onMotionChange);
    engine.stop();
  };
}
