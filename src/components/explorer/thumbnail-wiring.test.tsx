// @vitest-environment happy-dom
// The motion logic is tested in lib/thumbnail-motion.test.ts. These tests check
// that the explorer actually binds it and that the CSS honors reduced motion.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SEED_AREAS, SEED_CONCEPTS } from '../../lib/seed.fixtures';
import { THUMBNAILS_PAUSED_KEY } from '../../lib/pause-preference';
import { MOTION_ATTRIBUTE } from '../../lib/thumbnail-motion';
import { parseCss } from '../../tests/css';
import ConceptExplorer from './ConceptExplorer';
import explorerStyles from './ConceptExplorer.module.css';
import explorerCss from './ConceptExplorer.module.css?raw';
import thumbnailCss from './ConceptThumbnail.module.css?raw';

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

class FakeObserver {
  static instances: FakeObserver[] = [];
  observed: Element[] = [];
  disconnected = false;

  constructor(readonly notify: (entries: object[]) => void) {
    FakeObserver.instances.push(this);
  }

  observe(element: Element) {
    this.observed.push(element);
  }

  disconnect() {
    this.disconnected = true;
  }
}

describe('thumbnail motion wiring', () => {
  it('binds every thumbnail of the explorer and releases them on unmount', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    FakeObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<ConceptExplorer areas={SEED_AREAS} concepts={SEED_CONCEPTS} />);
    });
    const thumbnails = [...container.querySelectorAll('[data-thumbnail]')];
    const [observer] = FakeObserver.instances;

    expect(thumbnails).toHaveLength(SEED_CONCEPTS.length);
    expect(observer?.observed).toEqual(thumbnails);

    observer!.notify([{ target: thumbnails[0], isIntersecting: true }]);
    expect(thumbnails[0]!.getAttribute(MOTION_ATTRIBUTE)).toBe('running');

    act(() => root.unmount());
    expect(observer!.disconnected).toBe(true);
    container.remove();
  });
});

describe('pause control of the thumbnails', () => {
  async function mount() {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    FakeObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(<ConceptExplorer areas={SEED_AREAS} concepts={SEED_CONCEPTS} />);
    });
    const thumbnail = container.querySelector('[data-thumbnail]')!;
    const button = container.querySelector<HTMLButtonElement>('button[data-motion-toggle]')!;
    act(() => FakeObserver.instances[0]!.notify([{ target: thumbnail, isIntersecting: true }]));

    return {
      thumbnail,
      button,
      unmount() {
        act(() => root.unmount());
        container.remove();
      },
    };
  }

  it('pauses and resumes the thumbnails, and remembers the choice', async () => {
    const page = await mount();
    expect(page.button.textContent).toBe('Pausar animaciones de tarjetas');
    expect(page.thumbnail.getAttribute(MOTION_ATTRIBUTE)).toBe('running');

    act(() => page.button.click());
    expect(page.button.textContent).toBe('Reanudar animaciones de tarjetas');
    expect(page.thumbnail.getAttribute(MOTION_ATTRIBUTE)).toBe('paused');
    expect(window.localStorage.getItem(THUMBNAILS_PAUSED_KEY)).toBe('true');

    act(() => page.button.click());
    expect(page.thumbnail.getAttribute(MOTION_ATTRIBUTE)).toBe('running');
    page.unmount();
  });

  it('never starts them for a reader who paused them before', async () => {
    window.localStorage.setItem(THUMBNAILS_PAUSED_KEY, 'true');
    const page = await mount();

    expect(page.button.textContent).toBe('Reanudar animaciones de tarjetas');
    expect(page.thumbnail.getAttribute(MOTION_ATTRIBUTE)).toBeNull();
    page.unmount();
  });

  it('is offered only when scripting works and something can move', async () => {
    const page = await mount();

    expect(page.button.type).toBe('button');
    expect(page.button.closest('[data-explorer-controls]')).toBeTruthy();
    expect(page.button.classList.contains(explorerStyles.motion!)).toBe(true);
    const hidden = parseCss(explorerCss).find(
      (rule) =>
        rule.selectors.includes('.motion') &&
        rule.atRules.includes('@media (prefers-reduced-motion: reduce)'),
    );
    expect(hidden?.declarations.get('display')).toBe('none');
    page.unmount();
  });
});

describe('thumbnail motion and reduced motion', () => {
  const GATE = '@media (prefers-reduced-motion: no-preference)';
  const animated = parseCss(thumbnailCss).filter(
    (rule) =>
      !rule.atRules.some((atRule) => atRule.startsWith('@keyframes')) &&
      [...rule.declarations.keys()].some((property) => property.startsWith('animation')),
  );

  it('animates the thumbnails', () => {
    expect(animated.length).toBeGreaterThan(0);
  });

  it('declares every animation only for people who allow motion', () => {
    const ungated = animated.filter((rule) => !rule.atRules.includes(GATE));

    expect(ungated.map((rule) => rule.selectors.join(', '))).toEqual([]);
  });
});
