// Card thumbnails move only while they are on screen in a visible tab, and while
// the reader has not paused them. The CSS animations react to this attribute and
// are disabled for reduced motion.
import type { PausePreference } from './pause-preference';

export const MOTION_ATTRIBUTE = 'data-motion';

interface Observer<Target> {
  observe(target: Target): void;
  disconnect(): void;
}

interface MotionOptions<Target> {
  elements: readonly Target[];
  page: {
    readonly hidden: boolean;
    addEventListener(type: 'visibilitychange', listener: () => void): void;
    removeEventListener(type: 'visibilitychange', listener: () => void): void;
  };
  preference: Pick<PausePreference, 'isPaused' | 'subscribe'>;
  createObserver(
    callback: (entries: readonly { target: Target; isIntersecting: boolean }[]) => void,
  ): Observer<Target>;
}

/** Returns a function that stops the motion and releases every listener. */
export function bindThumbnailMotion<
  Target extends Pick<Element, 'setAttribute' | 'removeAttribute'>,
>({ elements, page, preference, createObserver }: MotionOptions<Target>): () => void {
  const onScreen = new Set<Target>();
  const started = new Set<Target>();

  const apply = (element: Target) => {
    if (onScreen.has(element) && !page.hidden && !preference.isPaused()) {
      started.add(element);
      element.setAttribute(MOTION_ATTRIBUTE, 'running');
    } else if (started.has(element)) {
      // Thumbnails that never started keep their static pose.
      element.setAttribute(MOTION_ATTRIBUTE, 'paused');
    }
  };
  const applyAll = () => elements.forEach(apply);

  const observer = createObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) onScreen.add(target);
      else onScreen.delete(target);
      apply(target);
    }
  });
  elements.forEach((element) => observer.observe(element));
  page.addEventListener('visibilitychange', applyAll);
  const leave = preference.subscribe(applyAll);

  return () => {
    leave();
    observer.disconnect();
    page.removeEventListener('visibilitychange', applyAll);
    elements.forEach((element) => element.removeAttribute(MOTION_ATTRIBUTE));
  };
}
