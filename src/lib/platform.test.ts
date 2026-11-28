import { describe, expect, it } from 'vitest';
import { getSearchShortcutHint } from './platform';

describe('getSearchShortcutHint', () => {
  it.each(['MacIntel', 'macOS', 'iPhone', 'iPad'])('uses the command key on %s', (platform) => {
    expect(getSearchShortcutHint(platform)).toBe('⌘K');
  });

  it.each(['Win32', 'Windows', 'Linux x86_64', 'Android', ''])(
    'uses the control key on %j',
    (platform) => {
      expect(getSearchShortcutHint(platform)).toBe('Ctrl K');
    },
  );
});
