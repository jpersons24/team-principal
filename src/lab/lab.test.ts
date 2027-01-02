import { describe, expect, it } from "vitest";
import { simulateSeason } from "@/sim/season";
import { GAME_TUNING, tuning, withTuning } from "@/sim/tuning";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import { toCsv } from "./csv";
import {
  buildWorld,
  changeIn,
  cleanBatch,
  cleanSettings,
  describeChanges,
  gameSettings,
  TUNING_GROUPS,
  type Batch,
} from "./settings";
import { simulateSamples } from "./simulate";
import { combine, compareMeasures, comparePairs, metricsOf } from "./stats";

const races: Batch = { mode: "races", count: 23, seed: 5, trackId: null };
const game = gameSettings();
const baseline = simulateSamples(game, races, 0, 23);

describe("tuning", () => {
  it("always goes back to the game's numbers", () => {
    withTuning({ softLife: 50 }, () => expect(tuning.softLife).toBe(50));
    expect(() =>
      withTuning({ softLife: 50 }, () => {
        throw new Error("stop");
      }),
    ).toThrow("stop");
    expect(tuning).toEqual(GAME_TUNING);
  });

  it("has a control for every number, with the game's within its limits", () => {
    const controls = TUNING_GROUPS.flatMap((g) => g.controls);
    expect(controls.map((c) => c.key).sort()).toEqual(
      Object.keys(GAME_TUNING).sort(),
    );
    for (const { key, min, max } of controls) {
      expect(GAME_TUNING[key]).toBeGreaterThanOrEqual(min);
      expect(GAME_TUNING[key]).toBeLessThanOrEqual(max);
    }
  });
});

describe("a batch", () => {
  it("plays the same seasons as the game when nothing is changed", () => {
    const batch: Batch = { mode: "seasons", count: 1, seed: 7, trackId: null };
    const { teams } = combine(simulateSamples(game, batch, 0, 1));
    const season = simulateSeason({
      seed: 7,
      teams: [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM],
      drivers: [...RACE_DRIVERS, ...DRIVER_POOL],
      calendar: CALENDAR_2026,
      playerTeamId: SAMPLE_PLAYER_TEAM.id,
    });
    for (const { id, points, wins } of season.teamStandings) {
      expect(teams[id]).toMatchObject({ points, wins });
    }
    expect(teams[season.teamStandings[0].id].titles).toBe(1);
  });

  it("does not depend on how it is split up", () => {
    const parts = [
      ...simulateSamples(game, races, 0, 4),
      ...simulateSamples(game, races, 4, 9),
    ];
    expect(parts).toEqual(baseline.slice(0, 9));
  });

  it("counts every race and starter once", () => {
    const { races: count, teams, drivers } = combine(baseline);
    expect(count).toBe(23);
    const starts = (all: typeof teams) =>
      Object.values(all).reduce((sum, t) => sum + t.starts, 0);
    expect(starts(teams)).toBe(23 * 24);
    expect(starts(drivers)).toBe(23 * 24);
  });

  it("can stay at one circuit", () => {
    const dry = { ...game, circuits: { rainChance: 0 } };
    const monaco: Batch = { ...races, count: 2, trackId: "monaco" };
    const { metrics } = combine(simulateSamples(dry, monaco, 0, 2));
    expect(metrics.rain?.mean).toBe(0);
  });
});

describe("changed settings", () => {
  it("show up in the results, and leave the next run alone", () => {
    const reliable = { ...game, tuning: { breakdowns: 0, mistakes: 0 } };
    const samples = simulateSamples(reliable, races, 0, 23);
    const change = comparePairs(
      metricsOf(samples),
      metricsOf(baseline),
      "retirements",
    );
    expect(change.by).toBeLessThan(0);
    expect(change.clear).toBe(true);
    expect(simulateSamples(game, races, 0, 2)).toEqual(baseline.slice(0, 2));
  });

  it("make a better car finish higher", () => {
    const teams = { player: { aero: 99, engine: 99, reliability: 99 } };
    const fast = combine(simulateSamples({ ...game, teams }, races, 0, 23));
    const before = combine(baseline);
    expect(fast.metrics.playerFinish!.mean).toBeLessThan(
      before.metrics.playerFinish!.mean - 5,
    );
  });

  it("apply to the drivers, the race plan and the pace", () => {
    const player = {
      drivers: ["owa", "her"] as [string, string],
      plan: "aggressive" as const,
      pace: "push" as const,
    };
    const { drivers } = combine(
      simulateSamples({ ...game, player }, races, 0, 3),
    );
    expect(drivers.owa.starts).toBe(3);
    expect(drivers.tsu).toBeUndefined();
  });

  it("survive settings at their limits", () => {
    const controls = TUNING_GROUPS.flatMap((g) => g.controls);
    for (const end of ["min", "max"] as const) {
      const extreme = {
        ...game,
        tuning: Object.fromEntries(controls.map((c) => [c.key, c[end]])),
      };
      const { metrics } = combine(simulateSamples(extreme, races, 0, 4));
      for (const { mean } of Object.values(metrics)) {
        expect(mean).toBeTypeOf("number");
        expect(Number.isFinite(mean)).toBe(true);
      }
    }
  });
});

describe("comparing", () => {
  it("finds no difference between a run and itself", () => {
    const metrics = metricsOf(baseline);
    expect(comparePairs(metrics, metrics, "passes")).toEqual({
      by: 0,
      margin: 0,
      clear: false,
    });
  });

  it("does not judge a handful of samples", () => {
    const few = { mean: 5, spread: 0.1, samples: 3 };
    const other = { ...few, mean: 1 };
    expect(compareMeasures(few, other)).toMatchObject({ by: 4, clear: false });
  });
});

describe("settings", () => {
  it("are cleaned before they are used", () => {
    expect(cleanSettings(null)).toEqual(game);
    expect(
      cleanSettings({
        tuning: { softLife: 1e9, hardLife: "x", other: 4, mediumLife: 165 },
        teams: { ferrari: { aero: -5 }, nobody: { aero: 5 } },
        player: { drivers: ["ver", "ver"], plan: "wild", pace: "save" },
      }),
    ).toEqual({
      ...game,
      tuning: { softLife: 500 },
      teams: { ferrari: { aero: 0 } },
      player: { ...game.player, pace: "save" },
    });
    expect(cleanBatch({ mode: "seasons", count: 1e9, seed: -4 })).toEqual({
      mode: "seasons",
      count: 1000,
      seed: 0,
      trackId: null,
    });
  });

  it("only keep what differs from the game", () => {
    const car = { aero: 62, engine: 85 };
    const changed = changeIn({}, "player", car, "aero", 80);
    expect(changed).toEqual({ player: { aero: 80 } });
    expect(changeIn(changed, "player", car, "aero", 62)).toEqual({});
    expect(describeChanges(game)).toEqual([]);
    expect(describeChanges({ ...game, teams: changed })).toEqual([
      "New Team aero: 80 (was 62)",
    ]);
  });

  it("never push a chance past certain", () => {
    const { calendar } = buildWorld({ ...game, circuits: { rainChance: 5 } });
    expect(Math.max(...calendar.map((t) => t.rainChance))).toBe(1);
  });
});

it("writes a file for spreadsheets", () => {
  const text = toCsv("=1+1", races, ["A, b"], combine(baseline));
  expect(text).toContain("run,'=1+1");
  expect(text).toContain('changed,"A, b"');
  expect(text).toContain("\r\nFerrari,46,");
});
