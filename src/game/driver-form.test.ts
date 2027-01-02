import { describe, expect, it } from "vitest";
import { MOST_LOST } from "@/data/driver-form";
import { DRIVER_POOL } from "@/data/drivers";
import { CALENDAR_2026 } from "@/data/tracks";
import { contactChance, passChance } from "@/sim/race-pace";
import { MISTAKES, simulateRace } from "@/sim/race";
import type { Incident, RaceReport } from "@/sim/race-types";
import type { LearnedRating, SaveGame } from "@/sim/types";
import {
  addDriverForm,
  evidenceFrom,
  learn,
  LEARNED_RATINGS,
  newForm,
  outlook,
  overall,
} from "./driver-form";
import { createOffers } from "./offers";
import { createOpening, createSaveGame } from "./opening";
import { nextRace } from "./race-day";
import { settleRace } from "./settle";

function newSave(seed: number, type = 0): SaveGame {
  const offers = createOffers(seed);
  return createSaveGame({
    ...createOpening(seed, "Test Racing"),
    sponsor: offers.sponsors[2].id,
    engine: offers.engines[2].supplier,
    director: offers.directors[1].name,
    drivers: [
      offers.drivers[type * 2].driver.id,
      offers.drivers[type * 2 + 1].driver.id,
    ],
  });
}

const track = CALENDAR_2026[0];
const save = newSave(7);
const report = simulateRace(nextRace(save)!);
const [first, second] = save.teams.find(
  (t) => t.id === save.playerTeamId,
)!.driverIds;

/** The same race with the first driver in another place, all on dry laps. */
function finishing(place: number, wetness = 0): RaceReport {
  const row = report.results.find((r) => r.driverId === first)!;
  const results = report.results.filter((r) => r.driverId !== first);
  results.splice(place - 1, 0, row);
  return {
    ...report,
    incidents: [],
    duels: [],
    conditions: report.conditions.map((c) => ({ ...c, wetness })),
    results: results.map((r, i) => ({ ...r, position: i + 1, retired: null })),
  };
}
const evidence = (from: RaceReport, rating: LearnedRating) =>
  evidenceFrom(from, first, track)[rating];

const only = (rating: LearnedRating, amount: number) => ({
  ...evidenceFrom(finishing(20), first, track),
  ...Object.fromEntries(
    LEARNED_RATINGS.map((r) => [
      r,
      { amount: r === rating ? amount : 0, reason: "because" },
    ]),
  ),
});

describe("racecraft", () => {
  it("helps to pass, and to stay out of trouble", () => {
    expect(passChance(track, 0.5, 10)).toBeGreaterThan(passChance(track, 0.5));
    expect(passChance(track, 0.5, -10)).toBeLessThan(passChance(track, 0.5));
    expect(contactChance(95)).toBeLessThan(contactChance(70));
  });
});

describe("what a race says about a driver", () => {
  it("counts the finish for pace, or for wet weather in the rain", () => {
    expect(evidence(finishing(5), "pace").amount).toBeGreaterThan(0);
    expect(evidence(finishing(24), "pace").amount).toBeLessThan(0);
    expect(evidence(finishing(5), "wetWeather").amount).toBeCloseTo(0);
    expect(evidence(finishing(5, 0.6), "wetWeather").amount).toBeGreaterThan(0);
    expect(evidence(finishing(5, 0.6), "pace").amount).toBeCloseTo(0);
  });

  it("does not blame a driver for a breakdown", () => {
    const race = finishing(24);
    const results = race.results.map((r) =>
      r.driverId === first ? { ...r, retired: "Engine failure" } : r,
    );
    expect(evidence({ ...race, results }, "pace").amount).toBe(0);
  });

  it("rewards a clean race, and not mistakes", () => {
    const race = finishing(20);
    expect(evidence(race, "consistency").amount).toBeGreaterThan(0);
    const spin = {
      kind: "spin",
      cause: MISTAKES[1],
      driverIds: [first],
      lap: 10,
    } as Incident;
    const spun = { ...race, incidents: [spin] };
    expect(evidence(spun, "consistency")).toMatchObject({ reason: "spun" });
    expect(evidence(spun, "consistency").amount).toBeLessThan(0);
  });

  it("counts a fight by how unlikely it was to be won", () => {
    const fight = (passed: boolean, chance: number) =>
      evidence(
        {
          ...finishing(20),
          duels: [
            { lap: 5, attackerId: first, defenderId: second, passed, chance },
          ],
        },
        "racecraft",
      ).amount;
    expect(fight(true, 0.2)).toBeGreaterThan(fight(true, 0.8));
    expect(fight(false, 0.8)).toBeLessThan(fight(false, 0.2));
    expect(fight(false, 0.2)).toBeLessThan(0);
  });
});

describe("learning", () => {
  const driver = save.drivers.find((d) => d.id === first)!;

  it("takes a few races to change a rating by one point", () => {
    let now = { driver, form: newForm() };
    let races = 0;
    while (now.driver.ratings.pace === driver.ratings.pace) {
      const next = learn(now.driver, now.form, only("pace", 5), 2026);
      races++;
      now = next;
      if (races === 2) {
        expect(outlook(now.driver, now.form).improving).toEqual(["pace"]);
      }
    }
    expect(races).toBe(3);
    expect(now.driver.ratings.pace).toBe(driver.ratings.pace + 1);
    expect(now.form.change.pace).toBe(1);
  });

  it("stops at a driver's potential, and at the most a season can cost", () => {
    const after = (amount: number) => {
      let now = { driver, form: newForm() };
      for (let i = 0; i < 300; i++) {
        now = learn(now.driver, now.form, only("pace", amount), 2026);
      }
      return now;
    };
    expect(after(-1).form.change.pace).toBe(-MOST_LOST);
    expect(outlook(after(-1).driver, after(-1).form).slipping).toEqual([]);
    const best = after(1).driver;
    expect(best.ratings.pace).toBeLessThanOrEqual(99);
    expect(overall(best.ratings)).toBeLessThanOrEqual(driver.potential);
  });

  it("comes easier to the young", () => {
    const age = (birthYear: number) =>
      learn({ ...driver, birthYear }, newForm(), only("pace", 0.1), 2026).form
        .progress.pace;
    expect(age(2005)).toBeGreaterThan(age(1996));
    expect(age(1996)).toBeGreaterThan(age(1985));
  });
});

describe("a season", () => {
  it.concurrent.each([1, 2, 3, 4])(
    "changes the player's drivers a little (seed %i)",
    (seed) => {
      const start = newSave(seed, seed % 5);
      let now = start;
      for (let race; (race = nextRace(now));) {
        now = settleRace(now, simulateRace(race));
      }
      const ids = Object.keys(now.driverForm);
      expect(ids).toHaveLength(2);
      for (const before of start.drivers) {
        const after = now.drivers.find((d) => d.id === before.id)!;
        if (!ids.includes(before.id)) {
          expect(after).toEqual(before);
          continue;
        }
        const changes = now.races
          .flatMap((r) => r.ratingChanges)
          .filter((c) => c.driverId === before.id);
        expect(changes.length).toBeGreaterThan(0);
        expect(changes.every((c) => c.reason)).toBe(true);
        for (const rating of LEARNED_RATINGS) {
          const by = after.ratings[rating] - before.ratings[rating];
          expect(by).toBe(now.driverForm[before.id].change[rating]);
          expect(Math.abs(by)).toBeLessThanOrEqual(6);
        }
      }
    },
  );
});

describe("a save from before racecraft", () => {
  it("gets the rating, and keeps its season", () => {
    const now = settleRace(save, report);
    const old = JSON.parse(JSON.stringify(now));
    delete old.driverForm;
    for (const d of old.drivers) delete d.ratings.racecraft;
    for (const r of old.races) delete r.ratingChanges;
    const upgraded = addDriverForm(old);
    for (const { id, ratings } of DRIVER_POOL) {
      const driver = upgraded.drivers.find((d) => d.id === id)!;
      expect(driver.ratings.racecraft).toBe(ratings.racecraft);
    }
    expect(upgraded.driverForm[first]).toEqual(newForm());
    expect(upgraded.races[0].ratingChanges).toEqual([]);
    expect(
      settleRace(upgraded, simulateRace(nextRace(upgraded)!)).racesCompleted,
    ).toBe(2);
    expect(addDriverForm(now)).toBe(now);
  });
});
