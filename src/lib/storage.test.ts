import { describe, expect, it } from 'vitest';
import { hashValue, readStored, writeStored } from './storage';

const memory = (text: string | null) => () => ({ getItem: () => text });
const blocked = (): never => {
  throw new Error('blocked');
};

describe('readStored', () => {
  it('returns the parsed value', () => {
    expect(readStored(memory('{"a":1}'), 'key')).toEqual({ value: { a: 1 } });
  });

  it('tells a missing value apart from an unreadable one', () => {
    expect(readStored(memory(null), 'key')).toEqual({ value: undefined });
    expect(readStored(memory('null'), 'key')).toEqual({ value: null });
    expect(readStored(memory('{oops'), 'key')).toBeUndefined();
    expect(readStored(blocked, 'key')).toBeUndefined();
  });
});

describe('writeStored', () => {
  it('writes JSON and reports success', () => {
    const written: string[][] = [];
    const ok = writeStored(
      () => ({ setItem: (key: string, value: string) => void written.push([key, value]) }),
      'key',
      [1],
    );

    expect(ok).toBe(true);
    expect(written).toEqual([['key', '[1]']]);
  });

  it('reports a blocked or full storage without throwing', () => {
    expect(writeStored(blocked, 'key', 1)).toBe(false);
  });
});

describe('hashValue', () => {
  it('changes when the value changes and only then', () => {
    expect(hashValue([['a', 1]])).toBe(hashValue([['a', 1]]));
    expect(hashValue([['a', 1]])).not.toBe(hashValue([['a', 2]]));
  });
});
