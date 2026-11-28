// Minimal in-memory stand-ins for the browser APIs used by the theme code.

export function createRoot(theme: string | null = null) {
  const attributes = new Map<string, string>();
  if (theme !== null) attributes.set('data-theme', theme);

  return {
    getAttribute: (name: string): string | null => attributes.get(name) ?? null,
    setAttribute: (name: string, value: string): void => {
      attributes.set(name, value);
    },
  };
}

export function createStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));

  return {
    getItem: (key: string): string | null => items.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      items.set(key, value);
    },
  };
}

/** Mirrors browsers that throw as soon as `window.localStorage` is accessed. */
export function blockedStorage(): never {
  throw new Error('SecurityError');
}
