// Small JSON values kept in a browser storage, which may refuse to keep them.

/** A getter, because merely reading `window.localStorage` can throw. */
export type StorageGetter<Method extends keyof Storage> = () => Pick<Storage, Method>;

/**
 * The stored value, `undefined` inside when there is none. The result itself is
 * `undefined` when the storage is blocked or the text is not JSON.
 */
export function readStored(
  getStorage: StorageGetter<'getItem'>,
  key: string,
): { value: unknown } | undefined {
  try {
    const text = getStorage().getItem(key);

    return { value: text === null ? undefined : JSON.parse(text) };
  } catch {
    return undefined;
  }
}

/** Whether the value could be saved. */
export function writeStored(
  getStorage: StorageGetter<'setItem'>,
  key: string,
  value: unknown,
): boolean {
  try {
    getStorage().setItem(key, JSON.stringify(value));

    return true;
  } catch {
    // Blocked or full storage.
    return false;
  }
}

/** Identifies a value, so stored answers never apply to edited content. */
export function hashValue(value: unknown): number {
  const text = JSON.stringify(value);
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (Math.imul(hash, 31) + text.charCodeAt(index)) | 0;
  }

  return hash;
}
