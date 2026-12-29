export type Rng = () => number;

/** Seeded random numbers in [0, 1). The same seed always gives the same sequence. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * An independent stream for one purpose, such as one car on one lap. Because
 * streams do not share state, changing one car's strategy leaves everyone
 * else's luck untouched when a race is rerun.
 */
export function rngFor(seed: number, ...keys: number[]): Rng {
  let hash = seed >>> 0;
  for (const key of keys) {
    hash = Math.imul(hash ^ (key + 0x9e3779b9), 0x85ebca6b);
    hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
    hash ^= hash >>> 16;
  }
  return createRng(hash);
}

/** A bell-curve random number with mean 0 and standard deviation 1. */
export function gaussian(rng: Rng): number {
  return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
}
