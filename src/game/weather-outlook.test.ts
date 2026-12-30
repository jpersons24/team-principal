import { describe, expect, it } from "vitest";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import type { RaceSetup } from "@/sim/race-types";
import { createEntries } from "@/sim/season";
import { bestCompoundClass } from "@/sim/tires";
import { chanceOfRainLater, createWeather } from "@/sim/weather";
import { strategyChoices } from "./race-day";
import { weatherOutlook } from "./weather-outlook";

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
    expect(average).toBeLessThan(0.1);
  });

  it("gives an honest chance of rain, and no hint of when", () => {
    const dry = races.filter((r) => r.weather[0].wetness === 0);
    for (const { setup, outlook } of dry) {
      expect(outlook).toEqual({
        sky: "No rain",
        rainUntil: 0,
        chanceOfRain: Math.round(chanceOfRainLater(setup.track) * 100),
        phases: [{ tires: "slicks", endLap: setup.track.laps }],
        wetness: Array(setup.track.laps + 1).fill(0),
      });
    }
    const expected = dry.reduce(
      (sum, r) => sum + chanceOfRainLater(r.setup.track),
      0,
    );
    const rained = dry.filter((r) => r.weather.some((w) => w.rain > 0));
    expect(Math.abs(rained.length - expected) / dry.length).toBeLessThan(0.03);
  });
});
