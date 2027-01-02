import { describe, expect, it } from "vitest";
import { lightsAt } from "./start-lights";

describe("the start lights", () => {
  it("come on one by one, go out together and then leave", () => {
    for (const seed of [0, 7, 999, 4294967295]) {
      const seen = Array.from({ length: 120 }, (_, i) =>
        lightsAt(i * 100, seed),
      ).filter((now, i, all) => now !== all[i - 1]);
      expect(seen).toEqual([0, 1, 2, 3, 4, 5, "out", null]);
    }
  });

  it("keep everyone waiting for a different time each race", () => {
    const wait = (seed: number) => {
      let ms = 0;
      while (lightsAt(ms, seed) !== "out") ms += 10;
      return ms;
    };
    expect(wait(1)).not.toBe(wait(500));
    for (const seed of [0, 999]) {
      expect(wait(seed)).toBeGreaterThan(4000);
      expect(wait(seed)).toBeLessThan(8000);
    }
  });
});
