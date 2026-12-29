import { describe, expect, it } from "vitest";
import { createRng } from "@/sim/rng";

const take = (seed: number, count: number) => {
  const rng = createRng(seed);
  return Array.from({ length: count }, () => rng());
};

describe("createRng", () => {
  it("repeats the same sequence for the same seed", () => {
    expect(take(2026, 100)).toEqual(take(2026, 100));
  });

  it("gives different sequences for different seeds", () => {
    expect(take(1, 10)).not.toEqual(take(2, 10));
  });

  it("stays in range and is evenly spread", () => {
    const values = take(7, 10_000);
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    expect(mean).toBeCloseTo(0.5, 1);
  });
});
