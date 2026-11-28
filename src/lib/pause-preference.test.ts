import { describe, expect, it, vi } from 'vitest';
import { THUMBNAILS_PAUSED_KEY, createPausePreference } from './pause-preference';

function createStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));

  return {
    values,
    get: () => ({
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    }),
  };
}

const blocked = () => {
  throw new Error('blocked');
};

describe('createPausePreference', () => {
  it('starts running when nothing was chosen', () => {
    expect(createPausePreference(createStorage().get).isPaused()).toBe(false);
  });

  it('remembers the choice for the next visit', () => {
    const storage = createStorage();
    createPausePreference(storage.get).setPaused(true);

    expect(storage.values.get(THUMBNAILS_PAUSED_KEY)).toBe('true');
    expect(createPausePreference(storage.get).isPaused()).toBe(true);
  });

  it.each(['"yes"', 'not json', '1'])('ignores the stored value %s', (value) => {
    const storage = createStorage({ [THUMBNAILS_PAUSED_KEY]: value });

    expect(createPausePreference(storage.get).isPaused()).toBe(false);
  });

  it('still works for the visit when storage is blocked', () => {
    const preference = createPausePreference(blocked);
    expect(preference.isPaused()).toBe(false);

    preference.setPaused(true);

    expect(preference.isPaused()).toBe(true);
  });

  it('tells its subscribers, until they leave', () => {
    const preference = createPausePreference(createStorage().get);
    const listener = vi.fn();
    const leave = preference.subscribe(listener);

    preference.setPaused(true);
    expect(listener).toHaveBeenCalledTimes(1);

    leave();
    preference.setPaused(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
