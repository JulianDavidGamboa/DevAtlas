import { describe, expect, it } from 'vitest';
import {
  getRouteProgress,
  PROGRESS_KEY,
  readProgress,
  setConceptDone,
  writeProgress,
} from './route-progress';
import type { Route } from './routes';

const holding = (text: string | null) => () => ({ getItem: () => text });

describe('readProgress', () => {
  it('is empty when nothing was stored', () => {
    expect(readProgress(holding(null))).toEqual([]);
  });

  it('reads what was written', () => {
    const store = new Map<string, string>();
    const storage = () => ({
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    });

    expect(writeProgress(storage, ['cache', 'sharding'])).toBe(true);

    expect(store.has(PROGRESS_KEY)).toBe(true);
    expect(readProgress(storage)).toEqual(['cache', 'sharding']);
  });

  it.each([
    ['broken JSON', '{'],
    ['another shape', '"cache"'],
    ['null', 'null'],
    ['an old version', '{"version":0,"done":["cache"]}'],
    ['no list', '{"version":1,"done":"cache"}'],
  ])('rejects %s', (_name, text) => {
    expect(readProgress(holding(text))).toBeUndefined();
  });

  it('drops entries that are not names, and repeats', () => {
    const text = '{"version":1,"done":["cache",4,null,"cache",{}]}';

    expect(readProgress(holding(text))).toEqual(['cache']);
  });

  it('survives a blocked storage', () => {
    const blocked = (): never => {
      throw new Error('blocked');
    };

    expect(readProgress(blocked)).toBeUndefined();
    expect(writeProgress(blocked, ['cache'])).toBe(false);
  });
});

describe('setConceptDone', () => {
  it('adds and removes a concept without repeating it', () => {
    expect(setConceptDone(['a'], 'b', true)).toEqual(['a', 'b']);
    expect(setConceptDone(['a', 'b'], 'b', true)).toEqual(['a', 'b']);
    expect(setConceptDone(['a', 'b'], 'a', false)).toEqual(['b']);
  });
});

describe('getRouteProgress', () => {
  const item = (slug: string) => ({ slug, title: slug, areaName: 'A' });
  const route: Route = {
    level: 'junior',
    summary: 's',
    outcomes: [],
    recommendation: 'r',
    stages: [
      { title: 'One', description: 'd', concepts: [item('a'), item('b')] },
      { title: 'Two', description: 'd', concepts: [item('c')] },
    ],
  };

  it('counts only the concepts of the route', () => {
    expect(getRouteProgress(route, new Set(['a', 'removed']))).toEqual({
      seen: 1,
      total: 3,
      percent: 33,
      complete: false,
    });
  });

  it('is complete when every concept was seen', () => {
    expect(getRouteProgress(route, new Set(['a', 'b', 'c']))).toMatchObject({
      percent: 100,
      complete: true,
    });
  });

  it('never completes a route without concepts', () => {
    expect(getRouteProgress({ ...route, stages: [] }, new Set())).toEqual({
      seen: 0,
      total: 0,
      percent: 0,
      complete: false,
    });
  });
});
