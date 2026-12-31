import { describe, expect, it } from "vitest";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import { advanceLap, copyRace, createRace } from "./race";
import { createEntries } from "./season";
import { isDry } from "./tires";
import { rejoinAfter } from "./traffic";

const entries = createEntries(
  [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM],
  [...RACE_DRIVERS, ...DRIVER_POOL],
);
const newRace = (seed: number) =>
  createRace({
    seed,
    track: CALENDAR_2026[seed % CALENDAR_2026.length],
    entries,
    playerDriverIds: [...SAMPLE_PLAYER_TEAM.driverIds],
  });

describe("traffic after a stop", () => {
  it("costs nothing in clean air, and time right behind a slower car", () => {
    const state = newRace(3);
    for (let lap = 0; lap < 12; lap++) advanceLap(state);
    const [leader, ...others] = state.order;
    const { pitLoss } = state.setup.track;
    others.forEach((car, i) => {
      car.totalTime = leader.totalTime + 500 + i;
    });
    const clear = rejoinAfter(state, leader, state.lap, state.lap + 1, "hard");
    expect(clear).toMatchObject({ lost: 0, position: 1, ahead: null });

    // Everyone else on old tires, just in front of where the leader comes out.
    others.forEach((car, i) => {
      car.totalTime = leader.totalTime + pitLoss - 1 - i * 0.5;
      car.tireWear = 0.9;
    });
    const stuck = rejoinAfter(state, leader, state.lap, state.lap + 1, "soft");
    expect(stuck.position).toBeGreaterThan(5);
    expect(stuck.lost).toBeGreaterThan(3);
  });

  it("says where a car comes out, give or take a few places", () => {
    let [off, stops] = [0, 0];
    for (let seed = 1; seed <= 23; seed++) {
      const state = newRace(seed);
      while (!state.finished) {
        const before = copyRace(state);
        advanceLap(state);
        const calm =
          !before.safetyCarLaps &&
          !state.safetyCarLaps &&
          state.weather[state.lap].wetness === 0;
        for (const stop of state.pitStops) {
          if (stop.lap !== state.lap || stop.error || !calm) continue;
          const car = before.cars.find(
            (c) => c.entry.driver.id === stop.driverId,
          )!;
          const { position } = rejoinAfter(
            before,
            car,
            before.lap,
            state.lap,
            stop.to,
          );
          off += Math.abs(position - state.cars[car.index].position);
          stops++;
        }
      }
    }
    expect(stops).toBeGreaterThan(300);
    expect(off / stops).toBeLessThan(1.5);
  });

  it("moves planned stops a few laps, and never the player's own plan", () => {
    let moved = 0;
    for (let seed = 1; seed <= 46; seed++) {
      const state = newRace(seed);
      while (!state.finished) advanceLap(state);
      for (const { lap, from, to } of state.movedStops) {
        moved++;
        expect(to).toBeGreaterThan(lap);
        expect(Math.abs(to - from)).toBeLessThanOrEqual(5);
      }

      const own = newRace(seed);
      const stints = Object.fromEntries(
        own.cars
          .filter((c) => c.isPlayer && isDry(c.compound))
          .map((c) => [c.entry.driver.id, c.plan.stints]),
      );
      if (Object.keys(stints).length === 0) continue;
      advanceLap(own, { stints });
      while (own.lap < 25) advanceLap(own);
      const forced = own.replans.map((r) => r.driverId);
      expect(
        own.movedStops.filter((m) => !forced.includes(m.driverId)),
      ).toEqual([]);
    }
    expect(moved).toBeGreaterThan(3);
  });
});
