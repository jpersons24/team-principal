import { describe, expect, it } from "vitest";
import { PRIZE_MONEY } from "@/data/economy";
import { CALENDAR_2026 } from "@/data/tracks";
import { simulateRace } from "@/sim/race";
import type { RaceReport } from "@/sim/race-types";
import { simulateSeason } from "@/sim/season";
import type { SaveGame } from "@/sim/types";
import { createOffers } from "./offers";
import { createOpening, createSaveGame } from "./opening";
import { nextRace } from "./race-day";
import {
  championship,
  isSeasonOver,
  racesToGo,
  settleRace,
  total,
} from "./settle";

/** A new team that took the cheapest (0) to dearest (1) option everywhere. */
function newSave(seed: number, level = 0.5, sponsor = 2): SaveGame {
  const offers = createOffers(seed);
  const at = <T>(list: T[], cost: (item: T) => number) =>
    list.toSorted((a, b) => cost(a) - cost(b))[
      Math.round(level * (list.length - 1))
    ];
  // The two cheapest, the two in the middle or the two dearest.
  const byPay = offers.drivers.toSorted((a, b) => a.salary - b.salary);
  const seat = (i: 0 | 1) => byPay[Math.round(level * 4) * 2 + i].driver.id;
  return createSaveGame({
    ...createOpening(seed, "Test Racing"),
    sponsor: offers.sponsors[sponsor].id,
    engine: at(offers.engines, (o) => o.cost).supplier,
    director: at(offers.directors, (o) => o.salary).name,
    drivers: [seat(0), seat(1)],
  });
}

const raceOnce = (save: SaveGame) =>
  settleRace(save, simulateRace(nextRace(save)!));

function playSeason(save: SaveGame): SaveGame {
  let now = save;
  while (!isSeasonOver(now)) now = raceOnce(now);
  return now;
}

/** A made-up race in which only the player's results matter. */
function report(
  save: SaveGame,
  places: [number | null, number | null],
  incidents: RaceReport["incidents"] = [],
): RaceReport {
  const team = save.teams.find((t) => t.id === save.playerTeamId)!;
  return {
    ...simulateRace(nextRace(save)!),
    incidents,
    results: team.driverIds.map((driverId, i) => ({
      position: places[i] ?? 24,
      driverId,
      teamId: team.id,
      grid: 20,
      lapsCompleted: 50,
      totalTime: 5000,
      gap: 10,
      lapsDown: 0,
      fastestLap: 90,
      stops: 1,
      points: places[i] === 10 ? 1 : 0,
      retired: places[i] === null ? "Crash" : null,
    })),
  };
}

const line = (save: SaveGame, label: string) =>
  save.races.at(-1)!.money.find((m) => m.label === label)?.amount;

describe("settling a race", () => {
  const save = newSave(7);
  const [{ sponsor, payPerRace, bonus }] = save.sponsors;

  it("pays prize money and sponsors, and takes off the costs", () => {
    const after = settleRace(save, report(save, [10, 20]));
    expect(line(after, "Prize money")).toBe(PRIZE_MONEY[9] + PRIZE_MONEY[19]);
    expect(line(after, sponsor)).toBe(payPerRace);
    expect(line(after, `${sponsor} bonus`)).toBe(bonus.amount);
    expect(after.balance).toBe(save.balance + total(after.races[0].money));
    expect(after.racesCompleted).toBe(1);
    expect(after.version).toBe(save.version + 1);
    // The save before the race is left alone.
    expect(save.races).toEqual([]);
  });

  it("bills the player for their own damage only", () => {
    const [own] = save.teams.at(-1)!.driverIds;
    const incident = (kind: "crash" | "damage", id: string) => ({
      id: 0,
      lap: 3,
      kind,
      driverIds: [id],
      cause: "Driver error",
      options: [],
      timeLost: 0,
    });
    const after = settleRace(
      save,
      report(
        save,
        [null, 20],
        [incident("crash", own), incident("crash", "x")],
      ),
    );
    expect(line(after, "Repairs")).toBe(-600_000);
    expect(line(after, "Prize money")).toBe(PRIZE_MONEY[19]);
    expect(line(after, `${sponsor} bonus`)).toBeUndefined();
  });

  it("renews a sponsor whose target was met, and loses one if not", () => {
    const run = (places: [number, number]) => {
      let now = save;
      for (let i = 0; i < save.sponsors[0].lengthInRaces; i++) {
        now = settleRace(now, report(now, places));
      }
      return now;
    };
    const kept = run([15, 24]);
    // It would run past the last race, so it gets shorter.
    expect(kept.sponsors[0].sponsor).toBe(sponsor);
    expect(kept.sponsors[0].racesLeft).toBe(racesToGo(kept));
    expect(kept.races.at(-1)!.sponsorNews[0]).toContain("renewed");
    const lost = run([16, 24]);
    expect(lost.sponsors).toEqual([]);
    expect(lost.races.at(-1)!.sponsorNews[0]).toContain("left");
    expect(line(raceOnce(lost), sponsor)).toBeUndefined();
  });
});

describe("a whole season, race by race", () => {
  it("ends after the last race with every result kept", () => {
    const end = playSeason(newSave(3));
    expect(end.races.map((r) => r.trackId)).toEqual(
      CALENDAR_2026.map((t) => t.id),
    );
    expect(racesToGo(end)).toBe(0);
    expect(nextRace(end)).toBeNull();
    expect(() => settleRace(end, {} as RaceReport)).toThrow();
    const { teams, drivers, place } = championship(end);
    expect(teams.reduce((sum, t) => sum + t.points, 0)).toBe(23 * 101);
    expect(drivers).toHaveLength(24);
    expect(teams[place - 1].id).toBe(end.playerTeamId);
  });

  it("matches a season simulated in one go", () => {
    const start = newSave(5);
    const { races } = simulateSeason({
      seed: 5,
      teams: start.teams,
      drivers: start.drivers,
      calendar: CALENDAR_2026,
      playerTeamId: start.playerTeamId,
    });
    // There, results change neither the people nor the moods.
    let now = start;
    while (!isSeasonOver(now)) {
      const teams = now.teams.map((t) =>
        t.id === now.playerTeamId
          ? { ...t, staff: start.teams.at(-1)!.staff }
          : t,
      );
      const { drivers, morale, bonds } = start;
      now = raceOnce({ ...now, teams, drivers, morale, bonds });
    }
    // Moods can differ from the default when a driver is number one.
    expect(now.races.map((r) => r.results)).toEqual(
      races.map((r) => r.results),
    );
  });

  it("fits in the browser's storage", () => {
    const size = JSON.stringify(playSeason(newSave(3))).length;
    expect(size).toBeLessThan(500_000);
  });
});

describe("season money", () => {
  it("is tight, but gets a sensible team through the season", () => {
    const balances = [1, 2, 3, 4, 5, 6].map(
      (seed) => playSeason(newSave(seed)).balance / 1_000_000,
    );
    // Prizes alone never make a new team rich, and a bad year can hurt.
    for (const balance of balances) {
      expect(balance).toBeGreaterThan(-20);
      expect(balance).toBeLessThan(40);
    }
    expect(balances.filter((b) => b > 0).length).toBeGreaterThanOrEqual(4);
  }, 30_000);
});
