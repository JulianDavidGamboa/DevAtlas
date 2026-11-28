export type Theme = 'light' | 'dark';

/** Shared with src/scripts/theme-init.js, which cannot import it. */
export const THEME_STORAGE_KEY = 'dev-atlas:theme';
export const THEME_CHOICE_ATTRIBUTE = 'data-theme-choice';
const THEME_TOGGLE_SELECTOR = '[data-theme-toggle]';

type ThemeRoot = Pick<Element, 'getAttribute' | 'setAttribute'>;

/** A getter, because merely reading `window.localStorage` can throw. */
type StorageGetter = () => Pick<Storage, 'setItem'>;

interface ThemeToggleOptions {
  root: ThemeRoot;
  button: {
    setAttribute(name: string, value: string): void;
    addEventListener(type: 'click', listener: () => void): void;
  };
  getStorage: StorageGetter;
  /** Subscribes to theme changes, whatever their origin. */
  onThemeChange(listener: () => void): void;
}

export function getOppositeTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark';
}

export function getThemeToggleLabel(theme: Theme): string {
  return theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
}

export function readAppliedTheme(root: Pick<ThemeRoot, 'getAttribute'>): Theme {
  return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

export function persistTheme(getStorage: StorageGetter, theme: Theme): void {
  try {
    getStorage().setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Blocked or full storage: the theme still applies to the current page.
  }
}

export function toggleTheme(root: ThemeRoot, getStorage: StorageGetter): Theme {
  const theme = getOppositeTheme(readAppliedTheme(root));

  root.setAttribute('data-theme', theme);
  root.setAttribute(THEME_CHOICE_ATTRIBUTE, theme);
  persistTheme(getStorage, theme);

  return theme;
}

export function bindThemeToggle({ root, button, getStorage, onThemeChange }: ThemeToggleOptions) {
  const syncLabel = () => {
    button.setAttribute('aria-label', getThemeToggleLabel(readAppliedTheme(root)));
  };

  button.addEventListener('click', () => {
    toggleTheme(root, getStorage);
    syncLabel();
  });
  onThemeChange(syncLabel);
  syncLabel();
}

/** Connects every theme toggle found in the page. */
export function initThemeToggles(page: Window & Pick<typeof globalThis, 'MutationObserver'>) {
  const root = page.document.documentElement;
  const onThemeChange = (listener: () => void) => {
    new page.MutationObserver(listener).observe(root, { attributeFilter: ['data-theme'] });
  };

  for (const button of page.document.querySelectorAll(THEME_TOGGLE_SELECTOR)) {
    bindThemeToggle({ root, button, getStorage: () => page.localStorage, onThemeChange });
  }
}
