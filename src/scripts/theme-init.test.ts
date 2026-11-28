import { describe, expect, it } from 'vitest';
// The exact source that gets inlined into <head>, so the shipped code is what runs here.
import themeInitSource from './theme-init.js?raw';
import { THEME_CHOICE_ATTRIBUTE, THEME_STORAGE_KEY, persistTheme, toggleTheme } from '../lib/theme';
import { blockedStorage, createRoot, createStorage } from '../lib/theme.fakes';

type Storage = ReturnType<typeof createStorage>;

interface Options {
  storage?: Storage | 'blocked';
  prefersDark?: boolean;
  matchMedia?: boolean;
}

function run({ storage = createStorage(), prefersDark = false, matchMedia = true }: Options = {}) {
  const root = createRoot();
  const windowListeners = new Map<string, (event: { persisted?: boolean }) => void>();
  const schemeListeners = new Map<string, () => void>();
  const darkScheme = {
    matches: prefersDark,
    addEventListener: (type: string, listener: () => void) => {
      schemeListeners.set(type, listener);
    },
  };
  // Any other query never matches and never notifies, as a mistyped one would.
  const unknownQuery = { matches: false, addEventListener: () => {} };

  const fakeWindow: Record<string, unknown> = {
    addEventListener: (type: string, listener: (event: { persisted?: boolean }) => void) => {
      windowListeners.set(type, listener);
    },
  };
  if (matchMedia) {
    fakeWindow.matchMedia = (query: string) =>
      query === '(prefers-color-scheme: dark)' ? darkScheme : unknownQuery;
  }
  Object.defineProperty(fakeWindow, 'localStorage', {
    get: () => (storage === 'blocked' ? blockedStorage() : storage),
  });

  new Function('window', 'document', themeInitSource)(fakeWindow, { documentElement: root });

  return {
    root,
    theme: () => root.getAttribute('data-theme'),
    changeSystemScheme(dark: boolean) {
      darkScheme.matches = dark;
      schemeListeners.get('change')?.();
    },
    showPage(persisted: boolean) {
      windowListeners.get('pageshow')?.({ persisted });
    },
  };
}

describe('theme init script: initial theme', () => {
  it('uses light when nothing is stored and the system prefers light', () => {
    expect(run().theme()).toBe('light');
  });

  it('follows prefers-color-scheme when nothing is stored', () => {
    expect(run({ prefersDark: true }).theme()).toBe('dark');
  });

  it.each([
    ['light', true],
    ['dark', false],
  ] as const)('prefers the stored %s theme over the system', (stored, prefersDark) => {
    const storage = createStorage();
    persistTheme(() => storage, stored);
    expect(run({ storage, prefersDark }).theme()).toBe(stored);
  });

  it('ignores invalid stored values', () => {
    const storage = createStorage({ [THEME_STORAGE_KEY]: 'sepia' });
    expect(run({ storage, prefersDark: true }).theme()).toBe('dark');
  });

  it('survives blocked storage', () => {
    expect(run({ storage: 'blocked', prefersDark: true }).theme()).toBe('dark');
  });

  it('defaults to light without matchMedia support', () => {
    expect(run({ matchMedia: false }).theme()).toBe('light');
  });
});

describe('theme init script: later changes', () => {
  it('follows system changes while the user has not chosen', () => {
    const page = run();
    page.changeSystemScheme(true);
    expect(page.theme()).toBe('dark');
  });

  it('keeps a stored choice when the system changes', () => {
    const page = run({ storage: createStorage({ [THEME_STORAGE_KEY]: 'light' }) });
    page.changeSystemScheme(true);
    expect(page.theme()).toBe('light');
  });

  it('keeps an in-page choice when storage is blocked and the system changes', () => {
    const page = run({ storage: 'blocked', prefersDark: true });
    toggleTheme(page.root, blockedStorage);
    page.changeSystemScheme(true);
    expect(page.root.getAttribute(THEME_CHOICE_ATTRIBUTE)).toBe('light');
    expect(page.theme()).toBe('light');
  });

  it('re-reads storage when a page is restored from the back/forward cache', () => {
    const storage = createStorage();
    const page = run({ storage });
    storage.setItem(THEME_STORAGE_KEY, 'dark');
    page.showPage(true);
    expect(page.theme()).toBe('dark');
  });

  it('does nothing on a regular page show', () => {
    const storage = createStorage();
    const page = run({ storage });
    storage.setItem(THEME_STORAGE_KEY, 'dark');
    page.showPage(false);
    expect(page.theme()).toBe('light');
  });
});
