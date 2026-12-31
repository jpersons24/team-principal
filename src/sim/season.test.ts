import { describe, expect, it } from "vitest";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import type { RaceReport } from "@/sim/race-types";
import { simulateSeason, standings } from "@/sim/season";

const run = (seed: number) =>
  simulateSeason({
    seed,
    teams: [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM],
    drivers: [...RACE_DRIVERS, ...DRIVER_POOL],
    calendar: CALENDAR_2026,
    playerTeamId: SAMPLE_PLAYER_TEAM.id,
  });

describe("simulateSeason", () => {
  it("gives the same season for the same seed", () => {
    expect(run(2026)).toEqual(run(2026));
  });

  it("hands out 101 points a race, equally in both tables", () => {
    const season = run(1);
    expect(season.races).toHaveLength(23);
    for (const table of [season.driverStandings, season.teamStandings]) {
      expect(table.reduce((sum, s) => sum + s.points, 0)).toBe(23 * 101);
    }
  });
});

// Wide limits: they catch a broken simulation, not a change of balance.
describe("460 simulated races", () => {
  const races = Array.from({ length: 20 }, (_, i) => run(1000 + i)).flatMap(
    (season) => season.races,
  );
  const average = (count: (race: RaceReport) => number) =>
    races.reduce((sum, race) => sum + count(race), 0) / races.length;
  const share = (test: (race: RaceReport) => boolean) =>
    average((race) => Number(test(race)));
  const within = (value: number, low: number, high: number) => {
    expect(value).toBeGreaterThan(low);
    expect(value).toBeLessThan(high);
  };
  const players = (race: RaceReport) =>
    race.results.filter((r) => r.teamId === SAMPLE_PLAYER_TEAM.id);

  it("has believable retirements, stops and safety cars", () => {
    within(
      average((r) => r.results.filter((x) => x.retired).length),
      1.5,
      4.5,
    );
    within(
      average((r) => r.pitStops.length / 24),
      1,
      2.2,
    );
    within(
      share((r) => r.conditions.some((c) => c.safetyCar)),
      0.3,
      0.75,
    );
  });

  it("rewards pole without deciding the race", () => {
    within(
      share((r) => r.results[0].grid === 1),
      0.25,
      0.65,
    );
  });

  it("puts the strongest teams in front, with upsets", () => {
    const table = standings(races, "teamId");
    const top = table.slice(0, 4).map((s) => s.id);
    expect(top.toSorted()).toEqual([
      "ferrari",
      "mclaren",
      "mercedes",
      "red-bull",
    ]);
    expect(
      new Set(races.map((r) => r.results[0].driverId)).size,
    ).toBeGreaterThan(5);
  });

  it("gives a new team a hard season with chances", () => {
    const finish = (position: number) =>
      share((r) =>
        players(r).some((p) => !p.retired && p.position <= position),
      );
    within(finish(15), 0.12, 0.45);
    within(finish(10), 0.005, 0.15);
  });

  it("asks the player for three or four decisions in a typical race", () => {
    const decisions = average((r) => {
      const ids = players(r).map((p) => p.driverId);
      return r.incidents.filter(
        (i) => i.options.length > 0 && ids.includes(i.driverIds[0]),
      ).length;
    });
    within(decisions, 2.5, 4.8);
  });
});
