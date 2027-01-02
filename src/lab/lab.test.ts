import { describe, expect, it } from "vitest";
import { simulateSeason } from "@/sim/season";
import { GAME_TUNING, tuning, withTuning } from "@/sim/tuning";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import { gameStats, playGame, POLICIES } from "@/game/autoplay";
import { GAME_PRICES, prices } from "@/game/prices";
import { toCsv } from "./csv";
import {
  buildWorld,
  changeIn,
  cleanBatch,
  cleanSettings,
  cleanSweep,
  describeChanges,
  gameSettings,
  PRICE_CONTROLS,
  settingsFor,
  sweepSettings,
  sweepValues,
  TUNING_GROUPS,
  type Batch,
} from "./settings";
import { simulateSamples } from "./simulate";
import {
  combine,
  compareMeasures,
  comparePairs,
  metricsOf,
  rangeOf,
} from "./stats";

const races: Batch = {
  mode: "races",
  count: 23,
  seed: 5,
  trackId: null,
  seasons: 1,
};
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
    const batch: Batch = { ...races, mode: "seasons", count: 1, seed: 7 };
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

describe("full games", () => {
  const games: Batch = { ...races, mode: "games", count: 2, seasons: 2 };

  it("are the same as in the game when nothing is changed", () => {
    const { bySeason, metrics, seasons, races } = combine(
      simulateSamples(game, games, 0, 2),
    );
    const played = [5, 6].map((seed) => playGame(seed, POLICIES.balanced, 2));
    expect(bySeason).toEqual(gameStats(played));
    expect({ seasons, races }).toEqual({ seasons: 4, races: 4 * 23 });
    expect(metrics.ended?.mean).toBe(0);
    expect(metrics.played?.mean).toBe(2);
  });

  it("end early when the prices are too high, and only then", () => {
    const expensive = { ...game, prices: { runningCost: 6 } };
    const { metrics, seasons } = combine(
      simulateSamples(expensive, games, 0, 2),
    );
    expect(metrics.ended?.mean).toBe(1);
    expect(metrics.debt?.mean).toBe(1);
    expect(seasons).toBe(2);
    expect(prices).toEqual(GAME_PRICES);
  });

  it("use the circuits, the tuning and the race plan of the settings", () => {
    const changed = {
      ...game,
      tuning: { breakdowns: 0 },
      circuits: { rainChance: 0, laps: 0.5 },
    };
    const one = { ...games, count: 1, seasons: 1 };
    const { metrics } = combine(simulateSamples(changed, one, 0, 1));
    expect(metrics.rain?.mean).toBe(0);
    const before = combine(simulateSamples(game, one, 0, 1));
    expect(metrics.stops!.mean).toBeLessThan(before.metrics.stops!.mean);
  });

  it("can be played at the highest and the lowest prices", () => {
    for (const end of ["min", "max"] as const) {
      const extreme = Object.fromEntries(
        PRICE_CONTROLS.map((c) => [c.key, c[end]]),
      );
      const one = { ...games, count: 1, seasons: 1 };
      const { metrics } = combine(
        simulateSamples({ ...game, prices: extreme }, one, 0, 1),
      );
      expect(Number.isFinite(metrics.money?.mean)).toBe(true);
    }
  });

  it("have a control for every price, with the game's within its limits", () => {
    expect(PRICE_CONTROLS.map((c) => c.key).sort()).toEqual(
      Object.keys(GAME_PRICES).sort(),
    );
    for (const { key, min, max } of PRICE_CONTROLS) {
      expect(GAME_PRICES[key]).toBeGreaterThanOrEqual(min);
      expect(GAME_PRICES[key]).toBeLessThanOrEqual(max);
    }
  });

  it("leave out the settings that do nothing in them", () => {
    const all = {
      ...game,
      teams: { player: { aero: 99 } },
      prices: { parts: 2 },
      policy: "careful" as const,
    };
    expect(settingsFor("games", all)).toEqual({ ...all, teams: {} });
    expect(settingsFor("races", all)).toEqual({ ...game, teams: all.teams });
  });
});

describe("a sweep", () => {
  it("tries values evenly apart", () => {
    const sweep = { from: 3, to: 1, steps: 5, setting: "prices.x" } as const;
    expect(sweepValues(sweep, 0.05)).toEqual([1, 1.5, 2, 2.5, 3]);
    expect(sweepValues(sweep, 1)).toEqual([1, 2, 3]);
    expect(sweepValues({ ...sweep, from: 0, to: 0.3, steps: 4 }, 0.1)).toEqual([
      0, 0.1, 0.2, 0.3,
    ]);
  });

  it("sets one setting and keeps the others", () => {
    const setting = sweepSettings("games").find(
      (s) => s.id === "prices.runningCost",
    )!;
    const before = { ...game, prices: { parts: 2, runningCost: 4 } };
    expect(setting.apply(before, 3).prices).toEqual({
      parts: 2,
      runningCost: 3,
    });
    expect(setting.apply(before, setting.game).prices).toEqual({ parts: 2 });
  });

  it("is cleaned before it is used", () => {
    const raw = { setting: "prices.runningCost", from: -5, to: 99, steps: 50 };
    expect(cleanSweep(raw, "games")).toEqual({
      setting: "prices.runningCost",
      from: 0,
      to: 6,
      steps: 8,
    });
    expect(cleanSweep(raw, "races")).toBeNull();
    expect(cleanSweep({ setting: "prices.other" }, "games")).toBeNull();
    expect(cleanSweep(null, "games")).toBeNull();
  });
});

describe("comparing", () => {
  it("knows how far luck can be off", () => {
    const none = { mean: 0, spread: 0, samples: 25 };
    expect(rangeOf(none, true)![0]).toBe(0);
    expect(rangeOf(none, true)![1]).toBeCloseTo(0.133, 2);
    expect(rangeOf({ mean: 5, spread: 2, samples: 100 }, false)).toEqual([
      5 - 0.392,
      5 + 0.392,
    ]);
    expect(rangeOf({ ...none, samples: 9 }, true)).toBeNull();
  });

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
      seasons: 1,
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
