import { describe, expect, it } from "vitest";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import { advanceLap, createRace, plansFor, replan } from "./race";
import type { RaceSetup, RaceState } from "./race-types";
import { createEntries } from "./season";
import { bestCompoundClass, isDry } from "./tires";
import type { Compound, PlanStyle, RacePlan } from "./types";
import { createWeather } from "./weather";

const entries = createEntries(
  [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM],
  [...RACE_DRIVERS, ...DRIVER_POOL],
);
const [player] = SAMPLE_PLAYER_TEAM.driverIds;
const STYLES: PlanStyle[] = ["safe", "balanced", "aggressive"];
const COMPOUNDS: Compound[] = ["soft", "medium", "hard", "intermediate", "wet"];

const setup = (seed: number, round: number): RaceSetup => ({
  seed,
  track: CALENDAR_2026[round],
  entries,
  playerDriverIds: [...SAMPLE_PLAYER_TEAM.driverIds],
});

const races = Array.from({ length: 460 }, (_, i) =>
  setup(i + 1, i % CALENDAR_2026.length),
).map((race) => ({ race, weather: createWeather(race.seed, race.track) }));
const wetStarts = races.filter(
  ({ weather }) => bestCompoundClass(weather[0].wetness) !== "dry",
);
const rainLater = races.filter(
  ({ weather }) =>
    weather[0].wetness === 0 && weather.some((w) => w.wetness > 0.3),
);

function expectWhole(plan: RacePlan, from: number, laps: number) {
  const ends = plan.stints.map((s) => s.endLap);
  expect(ends.at(-1)).toBe(laps);
  expect(ends[0]).toBeGreaterThan(from);
  expect(ends).toEqual(ends.toSorted((a, b) => a - b));
}

const carOf = (state: RaceState) =>
  state.cars.find((c) => c.entry.driver.id === player)!;

describe("plans for a wet start", () => {
  it("begins on the tires the track needs, then covers the dry laps", () => {
    expect(wetStarts.length).toBeGreaterThan(8);
    let dries = 0;
    for (const { race, weather } of wetStarts) {
      const start = bestCompoundClass(weather[0].wetness);
      const plans = plansFor(race, entries.length - 1);
      for (const style of STYLES) {
        const { stints } = plans[style];
        expect(stints[0].compound).toBe(start);
        expectWhole(plans[style], 0, race.track.laps);
        const firstDry = stints.findIndex((s) => isDry(s.compound));
        if (firstDry < 0) continue;
        dries++;
        expect(stints.slice(firstDry).every((s) => isDry(s.compound))).toBe(
          true,
        );
      }
      // The car really does start on the first tires of its plan.
      const car = carOf(createRace(race));
      expect(car.compound).toBe(car.plan.stints[0].compound);
    }
    expect(dries).toBeGreaterThan(8);
  });

  it("offers a gamble with more stops than the safe plan", () => {
    for (const { race } of wetStarts) {
      const { safe, aggressive } = plansFor(race, entries.length - 1);
      expect(aggressive.stints.length).toBeGreaterThanOrEqual(
        safe.stints.length,
      );
    }
  });
});

describe("plans when the race changes", () => {
  it("makes a new plan around rain that nobody planned for", () => {
    let changed = 0;
    for (const { race } of rainLater) {
      const state = createRace(race);
      while (!state.finished) {
        const before = state.replans.length;
        advanceLap(state);
        for (const { plan, lap } of state.replans.slice(before)) {
          expectWhole(plan, lap, race.track.laps);
          if (!isDry(plan.stints[0].compound)) changed++;
        }
      }
    }
    expect(changed).toBeGreaterThan(10);
  });

  it("plans on from the tires the player asks for", () => {
    for (const tires of COMPOUNDS) {
      const state = createRace(setup(8, 0));
      for (let lap = 0; lap < 5; lap++) advanceLap(state);
      advanceLap(state, { pit: { [player]: tires } });
      const car = carOf(state);
      expect(car.compound).toBe(tires);
      expect(car.plan.stints[0].compound).toBe(tires);
      expect(car.plan.stints[0].endLap).toBeGreaterThan(state.lap);
      expectWhole(car.plan, state.lap, state.setup.track.laps);
    }
  });

  it("can switch style on any lap, whatever the weather", () => {
    for (const { race } of [...wetStarts, ...rainLater].slice(0, 25)) {
      const state = createRace(race);
      while (!state.finished) {
        for (const style of STYLES) {
          const car = carOf(state);
          if (car.retired) break;
          const plan = replan(state, car, style);
          expect(plan.stints[0].compound).toBe(car.compound);
          expectWhole(plan, state.lap, race.track.laps);
        }
        advanceLap(state);
      }
    }
  });
});
