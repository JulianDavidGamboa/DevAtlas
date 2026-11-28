import { describe, expect, it } from 'vitest';
import { matchesQuery, normalizeText } from './search';

describe('normalizeText', () => {
  it.each([
    ['Caché', 'cache'],
    ['PROGRAMACIÓN', 'programacion'],
    ['Diseño', 'diseno'],
    ['pingüino', 'pinguino'],
    ['Caché', 'cache'],
  ])('normalizes %j to %j', (input, expected) => {
    expect(normalizeText(input)).toBe(expected);
  });
});

describe('matchesQuery', () => {
  const text = 'Caché Guardar respuestas costosas cerca de quien las pide.';

  it('ignores accents and case on both sides', () => {
    expect(matchesQuery(text, 'cache')).toBe(true);
    expect(matchesQuery(text, 'CÁCHE')).toBe(true);
  });

  it('matches everything for an empty or blank query', () => {
    expect(matchesQuery(text, '')).toBe(true);
    expect(matchesQuery(text, '   ')).toBe(true);
  });

  it('trims the query', () => {
    expect(matchesQuery(text, '  costosas  ')).toBe(true);
  });

  it('matches substrings as one phrase, not separate words', () => {
    expect(matchesQuery(text, 'puestas cost')).toBe(true);
    expect(matchesQuery(text, 'costosas respuestas')).toBe(false);
  });
});
