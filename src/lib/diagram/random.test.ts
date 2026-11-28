import { describe, expect, it } from 'vitest';
import { nextRandom } from './random';

function sequence(seed: number, length: number) {
  const values: number[] = [];
  let state = seed;
  for (let index = 0; index < length; index += 1) {
    const [value, next] = nextRandom(state);
    values.push(value);
    state = next;
  }

  return values;
}

describe('nextRandom', () => {
  it('repeats the same sequence for the same seed', () => {
    expect(sequence(7, 20)).toEqual(sequence(7, 20));
    expect(sequence(7, 20)).not.toEqual(sequence(8, 20));
  });

  it('spreads values over [0, 1)', () => {
    const values = sequence(1, 5000);

    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    const mean = values.reduce((total, value) => total + value, 0) / values.length;
    expect(mean).toBeGreaterThan(0.47);
    expect(mean).toBeLessThan(0.53);
  });
});
