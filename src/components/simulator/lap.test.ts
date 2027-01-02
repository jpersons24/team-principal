import { describe, expect, it } from "vitest";
import { CIRCUITS } from "@/data/circuits";
import { CALENDAR_2026 } from "@/data/tracks";
import { buildLap, HALF_ROAD, momentAt } from "./lap";

describe.each(CALENDAR_2026.map((track) => [track.id, track] as const))(
  "a simulator lap of %s",
  (id, track) => {
    const lap = buildLap(CIRCUITS[id], track.lengthKm);

    it("stays on the road at speeds a car can do", () => {
      for (let i = 0; i < lap.count; i++) {
        expect(Math.abs(lap.line[i])).toBeLessThan(HALF_ROAD);
        expect(lap.speed[i]).toBeGreaterThan(10);
        expect(lap.speed[i]).toBeLessThanOrEqual(92);
      }
    });

    it("takes about as long as a real lap", () => {
      expect(lap.duration / track.baseLap).toBeGreaterThan(0.7);
      expect(lap.duration / track.baseLap).toBeLessThan(1.3);
    });

    it("runs on into the next lap without a jump", () => {
      const end = momentAt(lap, lap.duration - 0.001);
      const start = momentAt(lap, lap.duration + 0.001);
      expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeLessThan(0.5);
      expect(Math.abs(end.speed - start.speed)).toBeLessThan(1);
    });
  },
);
