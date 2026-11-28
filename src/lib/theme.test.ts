import { describe, expect, it } from 'vitest';
import {
  THEME_CHOICE_ATTRIBUTE,
  THEME_STORAGE_KEY,
  bindThemeToggle,
  getOppositeTheme,
  getThemeToggleLabel,
  persistTheme,
  readAppliedTheme,
  toggleTheme,
} from './theme';
import { createRoot, createStorage, blockedStorage } from './theme.fakes';

describe('getOppositeTheme', () => {
  it('flips between light and dark', () => {
    expect(getOppositeTheme('light')).toBe('dark');
    expect(getOppositeTheme('dark')).toBe('light');
  });
});

describe('getThemeToggleLabel', () => {
  it('describes the action, not the current state', () => {
    expect(getThemeToggleLabel('light')).toBe('Cambiar a modo oscuro');
    expect(getThemeToggleLabel('dark')).toBe('Cambiar a modo claro');
  });
});

describe('readAppliedTheme', () => {
  it('reads the theme applied to the root element', () => {
    expect(readAppliedTheme(createRoot('dark'))).toBe('dark');
  });

  it.each([null, '', 'sepia'])('falls back to light when the attribute is %j', (value) => {
    expect(readAppliedTheme(createRoot(value))).toBe('light');
  });
});

describe('persistTheme', () => {
  it('stores the theme under the shared key', () => {
    const storage = createStorage();
    persistTheme(() => storage, 'dark');
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('does not throw when accessing storage is blocked', () => {
    expect(() => persistTheme(blockedStorage, 'dark')).not.toThrow();
  });

  it('does not throw when writing to storage fails', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(() => persistTheme(() => full, 'dark')).not.toThrow();
  });
});

describe('toggleTheme', () => {
  it('applies and persists the opposite theme', () => {
    const root = createRoot('light');
    const storage = createStorage();

    expect(toggleTheme(root, () => storage)).toBe('dark');
    expect(root.getAttribute('data-theme')).toBe('dark');
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('records the choice on the root so it survives blocked storage', () => {
    const root = createRoot('dark');

    expect(toggleTheme(root, blockedStorage)).toBe('light');
    expect(root.getAttribute('data-theme')).toBe('light');
    expect(root.getAttribute(THEME_CHOICE_ATTRIBUTE)).toBe('light');
  });
});

describe('bindThemeToggle', () => {
  function setup(theme: string) {
    const root = createRoot(theme);
    const storage = createStorage();
    const button = createRoot();
    let click: (() => void) | undefined;
    let themeChanged: (() => void) | undefined;

    bindThemeToggle({
      root,
      button: {
        setAttribute: button.setAttribute,
        addEventListener: (_type: string, listener: () => void) => {
          click = listener;
        },
      },
      getStorage: () => storage,
      onThemeChange: (listener) => {
        themeChanged = listener;
      },
    });

    return {
      root,
      storage,
      label: () => button.getAttribute('aria-label'),
      click: () => click?.(),
      changeTheme(next: string) {
        root.setAttribute('data-theme', next);
        themeChanged?.();
      },
    };
  }

  it('labels the button for the theme already applied', () => {
    expect(setup('dark').label()).toBe('Cambiar a modo claro');
  });

  it('toggles, persists and relabels on click', () => {
    const toggle = setup('light');
    toggle.click();

    expect(toggle.root.getAttribute('data-theme')).toBe('dark');
    expect(toggle.storage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(toggle.label()).toBe('Cambiar a modo claro');
  });

  it('relabels when the theme changes outside the button', () => {
    const toggle = setup('light');
    toggle.changeTheme('dark');

    expect(toggle.label()).toBe('Cambiar a modo claro');
  });
});
