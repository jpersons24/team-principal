import { describe, expect, it } from "vitest";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import { rainAhead, readTrack } from "./forecast";
import { advanceLap, createRace } from "./race";
import type { RaceSetup, RaceState } from "./race-types";
import { createEntries } from "./season";
import { bestCompoundClass, isDry } from "./tires";
import { createWeather, rainNow } from "./weather";

const entries = createEntries(
  [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM],
  [...RACE_DRIVERS, ...DRIVER_POOL],
);
const races = Array.from({ length: 900 }, (_, i): RaceSetup => ({
  seed: i + 1,
  track: CALENDAR_2026[i % CALENDAR_2026.length],
  entries,
  playerDriverIds: [...SAMPLE_PLAYER_TEAM.driverIds],
})).map((setup) => ({
  setup,
  weather: createWeather(setup.seed, setup.track),
}));
const rainLater = races.filter(
  ({ weather }) =>
    weather[0].wetness === 0 && weather.some((w) => w.wetness > 0.35),
);

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

function run({ setup }: { setup: RaceSetup }): RaceState {
  const state = createRace(setup);
  while (!state.finished) advanceLap(state);
  return state;
}
const reports = rainLater.slice(0, 50).map(run);

describe("the weather", () => {
  it("starts to rain partway around a lap, and not at full strength", () => {
    expect(rainLater.length).toBeGreaterThan(50);
    const points = rainLater.map(({ weather }) => {
      const first = weather.findIndex((w) => w.rain > 0);
      const { change, rain } = weather[first];
      expect(change!.at).toBeGreaterThan(0);
      expect(change!.at).toBeLessThan(1);
      expect(rain).toBeLessThan(change!.rain);
      return change!.at;
    });
    expect(Math.max(...points) - Math.min(...points)).toBeGreaterThan(0.6);
  });

  it("does not dry at the same rate in every race", () => {
    const rates = races.flatMap(({ weather }) => {
      const last = weather.findLastIndex((w) => w.rain > 0);
      if (last < 1 || weather[last].wetness < 0.4) return [];
      const after = weather[last + 5];
      return after ? [(weather[last].wetness - after.wetness) / 5] : [];
    });
    expect(rates.length).toBeGreaterThan(15);
    expect(Math.max(...rates)).toBeGreaterThan(Math.min(...rates) * 1.5);
  });
});

describe("what a crew can tell", () => {
  it("never names the lap on which rain starts", () => {
    for (const { setup, weather } of races) {
      for (let lap = 0; lap < setup.track.laps - 1; lap++) {
        const ahead = rainAhead(setup, weather, lap);
        if (!ahead) continue;
        expect(ahead.from).toBeGreaterThan(lap);
        expect(ahead.latest).toBeGreaterThan(ahead.from);
        expect(ahead.chance).toBeLessThan(100);
      }
    }
  });

  it("is honest about rain on the radar", () => {
    const calls = races.flatMap(({ setup, weather }) => {
      const first = weather.findIndex((w) => w.rain > 0);
      if (weather[0].wetness > 0) return [];
      return [10, 20, 30, 40].flatMap((lap) => {
        const ahead =
          first < 0 || first > lap ? rainAhead(setup, weather, lap) : null;
        return ahead && ahead.from - lap <= 4
          ? [{ said: ahead.chance / 100, came: first > lap ? 1 : 0 }]
          : [];
      });
    });
    expect(calls.length).toBeGreaterThan(40);
    const off = mean(calls.map((c) => c.said)) - mean(calls.map((c) => c.came));
    expect(Math.abs(off)).toBeLessThan(0.15);
  });

  it("differs by team, and better strategists are closer", () => {
    const [{ setup, weather }] = rainLater;
    const lap = weather.findIndex((w) => w.wetness > 0.2);
    const state = { setup, weather, conditions: [] };
    const views = setup.entries.map((e) => readTrack(state, e, lap));
    expect(new Set(views).size).toBe(setup.entries.length / 2);

    const errorOf = (strategist: number) =>
      mean(
        rainLater.flatMap((race) =>
          race.weather.flatMap(({ wetness }, n) => {
            if (wetness < 0.2) return [];
            const entry = { ...race.setup.entries[0], strategist };
            const view = readTrack({ ...race, conditions: [] }, entry, n);
            return [Math.abs(view - wetness)];
          }),
        ),
      );
    expect(errorOf(95)).toBeLessThan(errorOf(50));
    expect(errorOf(95)).toBeGreaterThan(0.01);
  });
});

describe("changing tires for rain", () => {
  it("waits until it rains, then splits the field", () => {
    const spreads: number[] = [];
    for (const { weather, pitStops } of reports) {
      const falls = weather.findIndex((w) => rainNow(w) > 0);
      const first = new Map<string, number>();
      for (const { from, to, lap, driverId } of pitStops) {
        if (!isDry(from) || isDry(to)) continue;
        // Nobody knows before the first drops.
        expect(lap).toBeGreaterThanOrEqual(falls);
        if (!first.has(driverId)) first.set(driverId, lap);
      }
      if (first.size < 10) continue;
      spreads.push(new Set(first.values()).size);
    }
    expect(spreads.length).toBeGreaterThan(15);
    expect(mean(spreads)).toBeGreaterThan(2.5);
  });

  it("gets most cars onto the right tires in the end", () => {
    let [right, all] = [0, 0];
    for (const { weather, laps } of reports) {
      for (const { lap, compound } of laps) {
        const { wetness } = weather[lap];
        if (wetness < 0.35) continue;
        all++;
        if (!isDry(compound) && bestCompoundClass(wetness) !== "dry") right++;
      }
    }
    expect(right / all).toBeGreaterThan(0.85);
  });
});
