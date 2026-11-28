/**
 * Seeded random number in [0, 1) and the seed that follows (mulberry32). The
 * seed travels with the simulation state, so every run can be repeated.
 */
export function nextRandom(seed: number): [value: number, nextSeed: number] {
  const nextSeed = (seed + 0x6d2b79f5) | 0;
  let mixed = Math.imul(nextSeed ^ (nextSeed >>> 15), nextSeed | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);

  return [((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296, nextSeed];
}
