import { describe, expect, it } from "vitest";
import { ROAD, SITES, TRACK } from "./layout";

const sites = Object.entries(SITES);

describe("the campus's layout", () => {
  it("keeps the plots apart", () => {
    for (const [name, a] of sites) {
      for (const [other, b] of sites) {
        if (name >= other) continue;
        const apart =
          Math.abs(a.x - b.x) >= (a.w + b.w) / 2 ||
          Math.abs(a.z - b.z) >= (a.d + b.d) / 2;
        expect(apart, `${name} and ${other}`).toBe(true);
      }
    }
  });

  it("keeps the track clear of the plots", () => {
    TRACK.forEach((from, i) => {
      const to = TRACK[(i + 1) % TRACK.length];
      for (let share = 0; share < 1; share += 0.05) {
        const x = from[0] + (to[0] - from[0]) * share;
        const z = from[1] + (to[1] - from[1]) * share;
        for (const [name, site] of sites) {
          const gap = Math.hypot(
            Math.max(0, Math.abs(x - site.x) - site.w / 2),
            Math.max(0, Math.abs(z - site.z) - site.d / 2),
          );
          expect(gap, `${name} at ${x}, ${z}`).toBeGreaterThan(ROAD / 2);
        }
      }
    });
  });
});
