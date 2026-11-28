// The engine learns about the page from here: screen, tab and motion preference.
import { describe, expect, it } from 'vitest';
import { connectDiagram, type DiagramPage } from './environment';

function setup({ hidden = false, reducedMotion = false, observer = true } = {}) {
  const calls: string[] = [];
  const engine = {
    start: ({ reducedMotion }: { reducedMotion: boolean }) => {
      calls.push(`start:${reducedMotion}`);
    },
    stop: () => {
      calls.push('stop');
    },
    setVisible: (visible: boolean) => {
      calls.push(`visible:${visible}`);
    },
    setReducedMotion: (value: boolean) => {
      calls.push(`reduced:${value}`);
    },
  };
  let visibilityListener: (() => void) | undefined;
  let motionListener: (() => void) | undefined;
  let notify: ((entries: { isIntersecting: boolean }[]) => void) | undefined;
  let disconnected = false;
  const element = {} as Element;
  const observed: Element[] = [];
  const query = {
    matches: reducedMotion,
    addEventListener: (_type: 'change', listener: () => void) => {
      motionListener = listener;
    },
    removeEventListener: (_type: 'change', listener: () => void) => {
      if (motionListener === listener) motionListener = undefined;
    },
  };
  const page: DiagramPage & { document: { hidden: boolean } } = {
    document: {
      hidden,
      addEventListener: (_type, listener) => {
        visibilityListener = listener;
      },
      removeEventListener: (_type, listener) => {
        if (visibilityListener === listener) visibilityListener = undefined;
      },
    },
    matchMedia: (text) => {
      calls.push(`media:${text}`);

      return query;
    },
    createObserver: observer
      ? (callback) => {
          notify = callback;

          return {
            observe: (target) => {
              observed.push(target);
            },
            disconnect: () => {
              disconnected = true;
            },
          };
        }
      : undefined,
  };

  const disconnect = connectDiagram(engine, element, page);
  const taken = () => calls.splice(0);

  return {
    taken,
    observed,
    element,
    disconnect,
    isDisconnected: () => disconnected,
    listeners: () => [visibilityListener, motionListener].filter(Boolean).length,
    see: (...states: boolean[]) =>
      notify?.(states.map((isIntersecting) => ({ isIntersecting }))),
    hide(value: boolean) {
      page.document.hidden = value;
      visibilityListener?.();
    },
    prefer(value: boolean) {
      query.matches = value;
      motionListener?.();
    },
  };
}

describe('connectDiagram', () => {
  it('starts with the motion preference and waits to be seen', () => {
    const page = setup({ reducedMotion: true });

    expect(page.taken()).toEqual([
      'media:(prefers-reduced-motion: reduce)',
      'start:true',
      'visible:false',
    ]);
    expect(page.observed).toEqual([page.element]);
  });

  it('is visible only on screen', () => {
    const page = setup();
    page.taken();

    page.see(true);
    page.see(false);
    // Only the latest of the queued entries counts.
    page.see(false, true);

    expect(page.taken()).toEqual(['visible:true', 'visible:false', 'visible:true']);
  });

  it('is not visible in a hidden tab', () => {
    const page = setup();
    page.see(true);
    page.taken();

    page.hide(true);
    page.hide(false);

    expect(page.taken()).toEqual(['visible:false', 'visible:true']);
  });

  it('stays hidden in a tab that opens in the background', () => {
    const page = setup({ hidden: true });
    page.taken();

    page.see(true);

    expect(page.taken()).toEqual(['visible:false']);
  });

  it('assumes it is on screen where IntersectionObserver is missing', () => {
    expect(setup({ observer: false }).taken()).toContain('visible:true');
  });

  it('follows changes of the motion preference', () => {
    const page = setup();
    page.taken();

    page.prefer(true);

    expect(page.taken()).toEqual(['reduced:true']);
  });

  it('releases everything and stops the engine', () => {
    const page = setup();
    page.taken();

    page.disconnect();

    expect(page.taken()).toEqual(['stop']);
    expect(page.isDisconnected()).toBe(true);
    expect(page.listeners()).toBe(0);
  });
});
