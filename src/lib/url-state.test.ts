import { describe, expect, it } from 'vitest';
import { buildFilterSearch, parseFilterSearch } from './url-state';

const AREAS = ['prog', 'db', 'arq'];
const parse = (search: string) => parseFilterSearch(search, AREAS);

describe('parseFilterSearch', () => {
  it('uses the defaults without parameters', () => {
    expect(parse('')).toEqual({ area: 'arq', level: 'all' });
  });

  it('reads area and level', () => {
    expect(parse('?area=db&nivel=senior')).toEqual({ area: 'db', level: 'senior' });
  });

  it('accepts the explicit "all" values', () => {
    expect(parse('?area=all&nivel=all')).toEqual({ area: 'all', level: 'all' });
  });

  it.each(['?area=zzz', '?area=', '?area=DB', '?area=__proto__', '?area=%E0%A4%A'])(
    'falls back to the default area for %j',
    (search) => {
      expect(parse(search).area).toBe('arq');
    },
  );

  it.each(['?nivel=zzz', '?nivel=', '?nivel=Senior', '?nivel=semi', '?nivel=toString'])(
    'falls back to every level for %j',
    (search) => {
      expect(parse(search).level).toBe('all');
    },
  );

  it('keeps the valid parameter when the other one is invalid', () => {
    expect(parse('?area=db&nivel=nope')).toEqual({ area: 'db', level: 'all' });
    expect(parse('?area=nope&nivel=junior')).toEqual({ area: 'arq', level: 'junior' });
  });

  it('takes the first value of a repeated parameter', () => {
    expect(parse('?area=db&area=prog').area).toBe('db');
  });
});

describe('buildFilterSearch', () => {
  it('leaves the URL clean for the default filters', () => {
    expect(buildFilterSearch('', { area: 'arq', level: 'all' })).toBe('');
    expect(buildFilterSearch('?area=db&nivel=senior', { area: 'arq', level: 'all' })).toBe('');
  });

  it('writes both area and level when a level is chosen', () => {
    expect(buildFilterSearch('', { area: 'arq', level: 'senior' })).toBe(
      '?area=arq&nivel=senior',
    );
  });

  it('writes only the area when every level is selected', () => {
    expect(buildFilterSearch('', { area: 'db', level: 'all' })).toBe('?area=db');
    expect(buildFilterSearch('', { area: 'all', level: 'all' })).toBe('?area=all');
  });

  it('replaces previous filter values', () => {
    expect(
      buildFilterSearch('?nivel=junior&area=prog', { area: 'db', level: 'master' }),
    ).toBe('?area=db&nivel=master');
  });

  it('preserves unrelated parameters', () => {
    expect(buildFilterSearch('?ref=mail&area=db', { area: 'prog', level: 'all' })).toBe(
      '?ref=mail&area=prog',
    );
    expect(buildFilterSearch('?ref=mail&area=db', { area: 'arq', level: 'all' })).toBe(
      '?ref=mail',
    );
  });

  it('round-trips every valid combination', () => {
    for (const area of ['all', ...AREAS]) {
      for (const level of ['all', 'trainee', 'senior'] as const) {
        expect(parse(buildFilterSearch('', { area, level }))).toEqual({ area, level });
      }
    }
  });
});
