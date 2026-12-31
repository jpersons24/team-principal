import type { Rng } from "../sim/rng.ts";

export const between = (rng: Rng, low: number, high: number) =>
  low + rng() * (high - low);

export const roundTo = (value: number, step: number) =>
  Math.round(value / step) * step;

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
