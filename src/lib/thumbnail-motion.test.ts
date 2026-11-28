import { describe, expect, it } from 'vitest';
import { createPausePreference } from './pause-preference';
import { MOTION_ATTRIBUTE, bindThumbnailMotion } from './thumbnail-motion';

function createElement() {
  const attributes = new Map<string, string>();

  return {
    motion: () => attributes.get(MOTION_ATTRIBUTE),
    setAttribute: (name: string, value: string) => {
      attributes.set(name, value);
    },
    removeAttribute: (name: string) => {
      attributes.delete(name);
    },
  };
}

type FakeElement = ReturnType<typeof createElement>;

function setup({ hidden = false } = {}) {
  const elements = [createElement(), createElement()];
  const listeners = new Map<string, () => void>();
  const observed: FakeElement[] = [];
  let notify: ((entries: { target: FakeElement; isIntersecting: boolean }[]) => void) | undefined;
  let disconnected = false;
  const preference = createPausePreference(() => {
    throw new Error('no storage');
  });
  let subscribers = 0;
  const page = {
    hidden,
    addEventListener: (type: string, listener: () => void) => {
      listeners.set(type, listener);
    },
    removeEventListener: (type: string, listener: () => void) => {
      if (listeners.get(type) === listener) listeners.delete(type);
    },
  };

  const stop = bindThumbnailMotion<FakeElement>({
    elements,
    page,
    preference: {
      isPaused: preference.isPaused,
      subscribe: (listener) => {
        subscribers += 1;
        const leave = preference.subscribe(listener);

        return () => {
          subscribers -= 1;
          leave();
        };
      },
    },
    createObserver: (callback) => {
      notify = callback;

      return {
        observe: (element) => {
          observed.push(element);
        },
        disconnect: () => {
          disconnected = true;
        },
      };
    },
  });

  return {
    elements,
    observed,
    stop,
    isDisconnected: () => disconnected,
    listenerCount: () => listeners.size + subscribers,
    pause: (paused: boolean) => preference.setPaused(paused),
    see(index: number, isIntersecting: boolean) {
      notify?.([{ target: elements[index]!, isIntersecting }]);
    },
    setHidden(value: boolean) {
      page.hidden = value;
      listeners.get('visibilitychange')?.();
    },
  };
}

const states = (elements: FakeElement[]) => elements.map((element) => element.motion());

describe('bindThumbnailMotion', () => {
  it('observes every thumbnail and starts none before it is seen', () => {
    const page = setup();

    expect(page.observed).toEqual(page.elements);
    expect(states(page.elements)).toEqual([undefined, undefined]);
  });

  it('runs only the thumbnails on screen', () => {
    const page = setup();
    page.see(0, true);
    page.see(1, false);

    expect(states(page.elements)).toEqual(['running', undefined]);
  });

  it('pauses a thumbnail that leaves the screen', () => {
    const page = setup();
    page.see(0, true);
    page.see(0, false);

    expect(page.elements[0]?.motion()).toBe('paused');
  });

  it('pauses everything while the tab is hidden and resumes afterwards', () => {
    const page = setup();
    page.see(0, true);

    page.setHidden(true);
    expect(states(page.elements)).toEqual(['paused', undefined]);

    page.setHidden(false);
    expect(states(page.elements)).toEqual(['running', undefined]);
  });

  it('does not start thumbnails in a tab that opens in the background', () => {
    const page = setup({ hidden: true });
    page.see(0, true);
    expect(page.elements[0]?.motion()).toBeUndefined();

    page.setHidden(false);
    expect(page.elements[0]?.motion()).toBe('running');
  });

  it('freezes the thumbnails while the reader pauses them', () => {
    const page = setup();
    page.see(0, true);

    page.pause(true);
    expect(states(page.elements)).toEqual(['paused', undefined]);
    page.see(1, true);
    expect(states(page.elements)).toEqual(['paused', undefined]);

    page.pause(false);
    expect(states(page.elements)).toEqual(['running', 'running']);
  });

  it('stays paused when the tab becomes visible again', () => {
    const page = setup();
    page.pause(true);
    page.see(0, true);
    page.setHidden(true);
    page.setHidden(false);

    expect(states(page.elements)).toEqual([undefined, undefined]);
  });

  it('releases its observer and listeners', () => {
    const page = setup();
    page.see(0, true);
    page.stop();

    expect(page.isDisconnected()).toBe(true);
    expect(page.listenerCount()).toBe(0);
    expect(states(page.elements)).toEqual([undefined, undefined]);
  });
});
