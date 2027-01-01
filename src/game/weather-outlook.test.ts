import { describe, expect, it } from "vitest";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import { createRace } from "@/sim/race";
import type { RaceSetup } from "@/sim/race-types";
import { createEntries } from "@/sim/season";
import { bestCompoundClass } from "@/sim/tires";
import { createWeather } from "@/sim/weather";
import { strategyChoices } from "./race-day";
import { raceForecast, weatherOutlook } from "./weather-outlook";

const entries = createEntries(
  [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM],
  [...RACE_DRIVERS, ...DRIVER_POOL],
);
const races = Array.from({ length: 1500 }, (_, i): RaceSetup => ({
  seed: i + 1,
  track: CALENDAR_2026[i % CALENDAR_2026.length],
  entries,
  playerDriverIds: [...SAMPLE_PLAYER_TEAM.driverIds],
})).map((setup) => ({
  setup,
  weather: createWeather(setup.seed, setup.track),
  outlook: weatherOutlook(setup),
}));

describe("weather outlook", () => {
  it("covers the whole race and matches the plans", () => {
    let wet = 0;
    for (const { setup, weather, outlook } of races) {
      const { laps } = setup.track;
      const { phases, rainUntil } = outlook;
      expect(phases.at(-1)!.endLap).toBe(laps);
      if (weather[0].wetness < 0.185) continue;
      wet++;
      const [first] = phases;
      const [id] = setup.playerDriverIds!;
      const { stints } = strategyChoices(setup)[id].balanced;
      expect(stints[0].compound).toBe(first.tires);
      // The switch to slicks comes when the track is expected to be dry.
      const slicks = phases.findIndex((p) => p.tires === "slicks");
      const dryFrom = phases[slicks - 1]?.endLap;
      if (slicks > 0 && laps - dryFrom >= 5) {
        expect(stints.some((s) => s.endLap === dryFrom)).toBe(true);
      }
      phases.forEach(({ tires, endLap }) => {
        const best = bestCompoundClass(outlook.wetness[endLap]);
        expect(best === "dry" ? "slicks" : best).toBe(tires);
      });
      expect(rainUntil > 0).toBe(weather[0].rain > 0);
      expect(rainUntil).toBeLessThanOrEqual(first.endLap);
    }
    expect(wet).toBeGreaterThan(30);
  });

  it("expects the rain to stop at about the right time", () => {
    const errors = races.flatMap(({ setup, weather, outlook }) => {
      const stop = weather.findIndex((w) => w.rain === 0) - 1;
      return outlook.rainUntil > 0 && stop > 0
        ? [Math.abs(outlook.rainUntil - stop) / setup.track.laps]
        : [];
    });
    expect(errors.length).toBeGreaterThan(20);
    const average = errors.reduce((a, b) => a + b) / errors.length;
    expect(average).toBeLessThan(0.18);
    expect(average).toBeGreaterThan(0.03);
  });

  it("gives an honest chance of rain", () => {
    const dry = races.filter((r) => r.weather[0].wetness === 0);
    const rains = (r: (typeof dry)[number]) =>
      r.weather.some((w) => w.rain > 0);
    for (const shown of [true, false]) {
      const group = dry.filter(
        ({ outlook }) => outlook.skies.some((s) => s.chance !== null) === shown,
      );
      expect(group.length).toBeGreaterThan(200);
      const expected =
        group.reduce((sum, r) => sum + r.outlook.chanceOfRain!, 0) / 100;
      const difference = group.filter(rains).length - expected;
      expect(Math.abs(difference) / group.length).toBeLessThan(0.06);
    }
    // The plans are for the track as it is, until the rain really comes.
    for (const { outlook, setup } of dry) {
      expect(outlook.phases).toEqual([
        { tires: "slicks", endLap: setup.track.laps },
      ]);
    }
  });

  it("closes in on the rain as it comes nearer", () => {
    const rainy = races.filter(
      ({ weather }) => weather.findIndex((w) => w.rain > 0) > 20,
    );
    expect(rainy.length).toBeGreaterThan(50);
    const missedBy = (lapsAhead: number) => {
      const errors = rainy.map(({ setup, weather }) => {
        const first = weather.findIndex((w) => w.rain > 0);
        const lap = first - lapsAhead;
        const { skies } = raceForecast({ ...createRace(setup), lap });
        const i = skies.findIndex((s) => s.chance !== null);
        if (i < 0) return null;
        // The middle of the laps on which it may start.
        const from = (skies[i - 1]?.endLap ?? 0) + 1;
        expect(skies[i].edge).toBe("starts");
        expect(skies[i].endLap).toBeGreaterThan(from);
        return Math.abs((from + skies[i].endLap) / 2 - first);
      });
      return errors.filter((e) => e !== null);
    };
    const mean = (list: number[]) =>
      list.reduce((a, b) => a + b, 0) / list.length;
    // Not everyone is warned from afar, and a few are surprised at the end.
    expect(missedBy(20).length).toBeLessThan(rainy.length);
    expect(missedBy(4).length).toBeGreaterThan(rainy.length * 0.88);
    expect(missedBy(4).length).toBeLessThan(rainy.length);
    expect(mean(missedBy(1))).toBeGreaterThan(0.5);
    expect(mean(missedBy(4))).toBeLessThan(mean(missedBy(20)));
    expect(mean(missedBy(20))).toBeLessThan(6);
  });

  it("covers every lap to the flag at any time", () => {
    for (const { setup } of races.slice(0, 200)) {
      const state = createRace(setup);
      const { laps } = setup.track;
      for (const lap of [0, 1, 15, 30, laps]) {
        const { skies, track, wetness } = raceForecast({ ...state, lap });
        for (const list of [skies, track]) {
          expect(list.at(-1)!.endLap).toBe(laps);
          list.slice(1).forEach(({ endLap }, i) => {
            expect(endLap).toBeGreaterThan(list[i].endLap);
          });
        }
        expect(wetness.length).toBe(laps + 1);
      }
    }
  });
});
