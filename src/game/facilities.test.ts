import { describe, expect, it } from "vitest";
import { CAR_PARTS } from "@/data/car-parts";
import {
  AERO_PER_RACE,
  FACILITIES,
  PRACTICE_BONUS,
  RESEARCH_COST,
} from "@/data/facilities";
import { CALENDAR_2026 } from "@/data/tracks";
import { TRAINING_COST } from "@/data/training";
import { simulateRace } from "@/sim/race";
import type { FacilityId, ResultRow, SaveGame } from "@/sim/types";
import {
  addFacilities,
  directorBoost,
  expectedPlace,
  researchFrom,
  researchTotal,
  startUpgrade,
  upgradeBlock,
} from "./facilities";
import { createOffers } from "./offers";
import { createOpening, createSaveGame } from "./opening";
import { nextRace } from "./race-day";
import { settleRace } from "./settle";

function newSave(seed: number, director = 2): SaveGame {
  const offers = createOffers(seed);
  return createSaveGame({
    ...createOpening(seed, "Test Racing"),
    sponsor: offers.sponsors[2].id,
    engine: offers.engines[2].supplier,
    director: offers.directors[director].name,
    drivers: [offers.drivers[6].driver.id, offers.drivers[7].driver.id],
  });
}

const race = (save: SaveGame) =>
  settleRace(save, simulateRace(nextRace(save)!));
const rich = (save: SaveGame): SaveGame => ({
  ...save,
  research: 1000,
  balance: 50_000_000,
});
const ownTeam = (save: SaveGame) =>
  save.teams.find((t) => t.id === save.playerTeamId)!;
const ownEntries = (save: SaveGame) =>
  nextRace(save)!.entries.filter((e) => e.teamId === save.playerTeamId);

describe("research points", () => {
  const save = newSave(7);
  const track = CALENDAR_2026[0];
  const expected = expectedPlace(save.teams, save.playerTeamId, track);
  const row = (position: number, share = 1, retired = false) =>
    ({
      teamId: save.playerTeamId,
      position,
      lapsCompleted: Math.round(track.laps * share),
      retired: retired ? "Crash" : null,
    }) as ResultRow;
  const from = (rows: ResultRow[], skill = 0) =>
    researchFrom(
      {
        ...save,
        technicalDirector: { ...save.technicalDirector, skill },
      },
      rows,
      track,
    );

  it("count the distance, and places better than the car should manage", () => {
    expect(from([row(expected), row(24)])).toMatchObject({
      distance: 20,
      places: 0,
    });
    expect(from([row(expected - 2), row(1)]).places).toBe(4 + 10);
    // A car that stops halfway only brings home half the data.
    expect(from([row(1, 0.5, true), row(24)])).toMatchObject({
      distance: 15,
      places: 0,
    });
  });

  it("grow with the skill of the technical director", () => {
    const rows = [row(expected), row(24)];
    expect(from(rows, 0).director).toBe(0);
    expect(from(rows, 80).director).toBe(Math.round(20 * directorBoost(80)));
    expect(from(rows, 80).director).toBeGreaterThan(from(rows, 40).director);
  });

  it("start too low for anything, and open up the first work in two races", () => {
    const parts = CAR_PARTS.map((part) => part.research);
    const cheapest = Math.min(...parts, TRAINING_COST.research);
    for (let seed = 1; seed <= 10; seed++) {
      const start = newSave(seed);
      expect(start.research).toBeGreaterThan(0);
      expect(start.research).toBeLessThan(cheapest);
      expect(race(race(start)).research).toBeGreaterThan(
        Math.max(cheapest, TRAINING_COST.research),
      );
    }
  });

  it("are added up after every race", () => {
    const one = race(save);
    const two = race(one);
    expect(one.research - save.research).toBe(
      researchTotal(one.races[0].research),
    );
    expect(two.research - one.research).toBe(
      researchTotal(two.races[1].research),
    );
  });
});

describe("upgrading a facility", () => {
  const save = rich(newSave(7));

  it("takes points and money, then opens after some races", () => {
    let now = startUpgrade(save, "practice");
    expect(now.research).toBe(save.research - RESEARCH_COST[0]);
    expect(now.balance).toBe(save.balance - FACILITIES.practice.cost[0]);
    now = race(now);
    expect(now.facilities.practice).toBe(0);
    expect(now.builds).toEqual([{ facility: "practice", racesLeft: 1 }]);
    now = race(now);
    expect(now.facilities.practice).toBe(1);
    expect(now.builds).toEqual([]);
    expect(now.races[1].facilityNews[0]).toContain("practice car is ready");
    const upkeep = race(now).races[2].money.find(
      (m) => m.label === "Facilities",
    );
    expect(upkeep?.amount).toBe(-FACILITIES.practice.upkeep);
  });

  it("runs at most two at once, in different facilities", () => {
    const one = startUpgrade(save, "practice");
    expect(startUpgrade(one, "practice")).toBe(one);
    const two = startUpgrade(one, "simulator");
    expect(two.builds).toHaveLength(2);
    expect(upgradeBlock(two, "development")).toBe("busy");
    expect(startUpgrade(two, "development")).toBe(two);
  });

  it("needs both the points and the money", () => {
    const id = "development";
    expect(upgradeBlock({ ...save, research: 59 }, id)).toBe("research");
    expect(upgradeBlock({ ...save, balance: 0 }, id)).toBe("money");
    const poor = { ...save, research: 0, balance: 0 };
    expect(upgradeBlock(poor, id)).toBe("research-and-money");
    expect(startUpgrade(poor, id)).toBe(poor);
  });

  it("stops at the highest level", () => {
    const facilities = { ...save.facilities, simulator: 4 };
    expect(upgradeBlock({ ...save, facilities }, "simulator")).toBe("highest");
  });
});

describe("what facilities do", () => {
  const save = newSave(7);
  const at = (id: FacilityId, level: number): SaveGame => ({
    ...save,
    facilities: { ...save.facilities, [id]: level },
  });

  it("improves the car after every race, from the workshop", () => {
    const aero = (s: SaveGame) => ownTeam(s).car.aero;
    expect(aero(race(save))).toBe(aero(save));
    expect(aero(race(at("development", 2)))).toBeCloseTo(
      aero(save) + AERO_PER_RACE[2],
    );
  });

  it("trains the player's people only", () => {
    const [before] = ownEntries(save);
    const [crew] = ownEntries(at("practice", 2));
    expect(crew.pitCrew).toBe(before.pitCrew + 2 * PRACTICE_BONUS);
    const [driver] = ownEntries(at("simulator", 4));
    const { consistency } = driver.driver.ratings;
    expect(consistency).toBeGreaterThan(before.driver.ratings.consistency);
    expect(consistency).toBeLessThanOrEqual(99);
    expect(driver.raceEngineer).toBeGreaterThan(before.raceEngineer);
    const rivals = (s: SaveGame) =>
      nextRace(s)!.entries.filter((e) => e.teamId !== s.playerTeamId);
    expect(rivals(at("simulator", 4))).toEqual(rivals(save));
  });

  it("is worth it over a season, without buying the title", () => {
    const season = (seed: number, upgrades: boolean) => {
      let now = newSave(seed);
      while (nextRace(now)) {
        if (upgrades && now.balance > 6_000_000) {
          now = startUpgrade(startUpgrade(now, "development"), "simulator");
        }
        now = race(now);
      }
      const late = now.races.slice(-6).flatMap((r) => r.results);
      const own = late.filter((r) => r.teamId === now.playerTeamId);
      return own.reduce((sum, r) => sum + r.position, 0) / own.length;
    };
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
    const average = (upgrades: boolean) =>
      seeds.reduce((sum, seed) => sum + season(seed, upgrades), 0) /
      seeds.length;
    const gained = average(false) - average(true);
    expect(gained).toBeGreaterThan(0.5);
    expect(gained).toBeLessThan(6);
  }, 30_000);
});

describe("a save from before facilities", () => {
  it("keeps its season and is paid for the races so far", () => {
    const now = race(race(newSave(7)));
    const old = JSON.parse(JSON.stringify(now));
    for (const key of ["research", "facilities", "builds"]) delete old[key];
    for (const r of old.races) {
      for (const key of ["research", "balance", "facilityNews"]) delete r[key];
    }
    const upgraded = addFacilities(old);
    expect(upgraded.balance).toBe(now.balance);
    expect(upgraded.races.map((r) => r.balance)).toEqual(
      now.races.map((r) => r.balance),
    );
    expect(upgraded.research).toBeGreaterThan(40);
    expect(upgraded.facilities).toEqual(now.facilities);
    expect(race(upgraded).racesCompleted).toBe(3);
    // One that is up to date is left alone.
    expect(addFacilities(now)).toBe(now);
  });
});
