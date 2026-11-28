export const DEFAULT_SHORTCUT_HINT = 'Ctrl K';

const APPLE_PLATFORM = /mac|iphone|ipad|ipod/i;

/** Keyboard hint for the search shortcut, based on the platform name. */
export function getSearchShortcutHint(platform: string): string {
  return APPLE_PLATFORM.test(platform) ? '⌘K' : DEFAULT_SHORTCUT_HINT;
}
