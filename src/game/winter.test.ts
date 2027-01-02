import { describe, expect, it } from "vitest";
import { PLACE_MONEY } from "@/data/winter";
import { simulateRace } from "@/sim/race";
import { yearSeed } from "@/sim/season";
import type { SaveGame } from "@/sim/types";
import { overall } from "./driver-form";
import { createOffers } from "./offers";
import { createOpening, createSaveGame, type Seat } from "./opening";
import { nextRace } from "./race-day";
import { isSeasonOver, settleRace } from "./settle";
import {
  addSeasons,
  chooseForWinter,
  leftForNextSeason,
  releaseFee,
  startNextSeason,
  startWinter,
  winterBudget,
  winterDone,
  winterOffers,
  winterOutlook,
} from "./winter";

/** A team with a driver of type 3 (two seasons) in each seat. */
function newSave(seed: number): SaveGame {
  const offers = createOffers(seed);
  return createSaveGame({
    ...createOpening(seed, "Test Racing"),
    sponsor: offers.sponsors[2].id,
    engine: offers.engines[2].supplier,
    director: offers.directors[2].name,
    drivers: [offers.drivers[0][3].driver.id, offers.drivers[1][3].driver.id],
  });
}

const raceOnce = (save: SaveGame) =>
  settleRace(save, simulateRace(nextRace(save)!));

function playSeason(save: SaveGame): SaveGame {
  let now = save;
  while (!isSeasonOver(now)) now = raceOnce(now);
  return now;
}

/** Signs the cheapest option for everything that is still open. */
function signCheapest(save: SaveGame): SaveGame {
  const offers = winterOffers(save);
  let now = chooseForWinter(save, {
    sponsor: offers.sponsors[4].id,
    director: offers.directors.toSorted((a, b) => a.salary - b.salary)[0].name,
  });
  for (const seat of [0, 1] as Seat[]) {
    const [own, ...others] = offers.drivers[seat];
    const [best] = [
      { id: own.driver.id, cost: own.salary },
      ...others.map((o) => ({
        id: o.driver.id,
        cost: o.salary + releaseFee(own),
      })),
    ].sort((a, b) => a.cost - b.cost);
    const drivers: [string | null, string | null] = [...now.winter!.drivers];
    drivers[seat] = best.id;
    now = chooseForWinter(now, { drivers });
  }
  const engine = offers.engines.toSorted((a, b) => a.cost - b.cost)[0];
  return chooseForWinter(now, { engine: engine.supplier });
}

const finished = playSeason(newSave(4));
const winter = startWinter(finished);
const offers = winterOffers(winter);

describe("the winter", () => {
  it("only starts once the season is over", () => {
    const save = newSave(4);
    expect(startWinter(save)).toBe(save);
    expect(winter.winter).toBeDefined();
    expect(startWinter(winter)).toBe(winter);
  });

  it("keeps drivers under contract, and lets the player renew the others", () => {
    const own = winter.teams.at(-1)!.driverIds;
    own.forEach((id, seat) => {
      const left = finished.driverContracts[id].seasonsLeft - 1;
      const [offer, ...others] = offers.drivers[seat];
      expect(offer.driver.id).toBe(id);
      expect(offer.current).toBe(
        left > 0 ? "under-contract" : "contract-ended",
      );
      expect(winter.winter!.drivers[seat]).toBe(left > 0 ? id : null);
      expect(others).toHaveLength(5);
    });
    const ids = offers.drivers.flat().map((o) => o.driver.id);
    expect(new Set(ids).size).toBe(12);
    // Nobody who races for another team.
    const rivals = winter.teams.slice(0, -1).flatMap((t) => t.driverIds);
    expect(ids.filter((id) => rivals.includes(id))).toEqual([]);
  });

  it("charges half the pay for each season left of a driver who has to go", () => {
    const save = structuredClone(finished);
    const [id] = save.teams.at(-1)!.driverIds;
    save.driverContracts[id] = {
      salary: 3_000_000,
      seasonsLeft: 3,
      pointsBonus: 100_000,
      status: "equal",
    };
    const before = startWinter({ ...save, balance: 50_000_000 });
    const list = winterOffers(before);
    expect(releaseFee(list.drivers[0][0])).toBe(3_000_000);
    const other = list.drivers[0][3];
    const after = chooseForWinter(before, {
      drivers: [other.driver.id, before.winter!.drivers[1]],
    });
    expect(
      winterBudget(before, list).balance - winterBudget(after, list).balance,
    ).toBe(other.salary); // The fee equals the salary that is saved.
    expect(winterBudget(after, list).lines).toContainEqual({
      label: expect.stringContaining("Releasing"),
      amount: -3_000_000,
    });
  });

  it("changes the other drivers a little, but not the player's own", () => {
    const own = finished.teams.at(-1)!.driverIds;
    let changed = 0;
    finished.drivers.forEach((before, i) => {
      const after = winter.drivers[i];
      const by = overall(after.ratings) - overall(before.ratings);
      if (own.includes(before.id)) expect(after).toBe(before);
      else if (by !== 0) changed++;
      expect(Math.abs(by)).toBeLessThan(4);
      if (by > 0) {
        expect(overall(after.ratings)).toBeLessThanOrEqual(after.potential);
      }
    });
    expect(changed).toBeGreaterThan(20);
  });
});

describe("the next season", () => {
  const ready = signCheapest(winter);
  const next = startNextSeason(ready);

  it("waits until everyone is signed", () => {
    expect(startNextSeason(winter)).toBe(winter);
    expect(winterDone(ready, offers)).toBe(true);
  });

  it("starts over where it should, and keeps the rest", () => {
    expect(next).toMatchObject({
      season: 2027,
      racesCompleted: 0,
      races: [],
      research: finished.research,
      facilities: finished.facilities,
      reputation: finished.reputation,
      balance: winterBudget(ready, offers).balance,
    });
    expect(next.winter).toBeUndefined();
    expect(next.history).toHaveLength(1);
    expect(next.sponsors).toHaveLength(1);
    const { driverIds } = next.teams.at(-1)!;
    expect(Object.keys(next.driverContracts).toSorted()).toEqual(
      driverIds.toSorted(),
    );
    for (const team of next.teams) {
      for (const rating of Object.values(team.car)) {
        expect(rating).toBeGreaterThan(39);
        expect(rating).toBeLessThanOrEqual(99);
      }
    }
  });

  it("has races of its own", () => {
    expect(nextRace(next)!.seed).not.toBe(nextRace(newSave(4))!.seed);
    expect(raceOnce(next).racesCompleted).toBe(1);
  });

  it("keeps half of what the car gained", () => {
    const team = finished.teams.at(-1)!;
    const better = structuredClone(winter);
    better.teams.at(-1)!.car.aero += 10;
    const after = startNextSeason(signCheapest(better));
    expect(after.teams.at(-1)!.car.aero).toBeCloseTo(
      next.teams.at(-1)!.car.aero + 5,
    );
    expect(team.car.aero).toBeLessThan(99);
  });
});

describe("a team that runs out of money", () => {
  // The races do not matter here, only the money and the contracts.
  const afterSeason = (seed: number, balance: number): SaveGame => ({
    ...newSave(seed),
    racesCompleted: finished.racesCompleted,
    races: finished.races,
    balance,
  });

  it("is over for good when it cannot pay for the cheapest line-up", () => {
    const broke = afterSeason(4, -60_000_000);
    const over = startWinter(broke);
    expect(over).toEqual({
      ...broke,
      version: broke.version + 1,
      ended: true,
    });
    expect(startWinter(over)).toBe(over);
    expect(startNextSeason(over)).toBe(over);
  });

  it("ends exactly when its winter could not be finished", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const left = leftForNextSeason(afterSeason(seed, 0));
      expect(startWinter(afterSeason(seed, -left - 1)).ended).toBe(true);
      const saved = startWinter(afterSeason(seed, -left));
      expect(saved.ended).toBeUndefined();
      // No reputation is lost, as the debt comes out of the payout.
      expect(saved.reputation).toBe(newSave(seed).reputation);
      const best = winterOffers(saved);
      const pairs = best.drivers[0].flatMap((a) =>
        best.drivers[1].map((b) => [a.driver.id, b.driver.id] as const),
      );
      const done = best.sponsors.some(({ id: sponsor }) =>
        pairs.some(([a, b]) => {
          const winter = {
            sponsor,
            engine: best.engines.toSorted((x, y) => x.cost - y.cost)[0]
              .supplier,
            director: best.directors.toSorted((x, y) => x.salary - y.salary)[0]
              .name,
            drivers: [a, b] as [string, string],
            numberOne: null,
          };
          return winterDone({ ...saved, winter }, best);
        }),
      );
      expect(done).toBe(true);
    }
  });

  it("is warned during the season, once there are results to go by", () => {
    const first = newSave(4);
    const later = raceOnce(raceOnce(raceOnce(first)));
    expect(winterOutlook(raceOnce(first))).toBeNull();
    expect(winterOutlook(later)).toBeGreaterThan(0);
    expect(winterOutlook({ ...later, balance: -60_000_000 })).toBeLessThan(0);
    expect(winterOutlook(finished)).toBeNull();
  });
});

it("pays more for every better place", () => {
  expect(PLACE_MONEY).toHaveLength(12);
  expect(PLACE_MONEY).toEqual(PLACE_MONEY.toSorted((a, b) => b - a));
});

it("brings older saves up to date", () => {
  const { history, ...old } = newSave(1);
  expect(history).toEqual([]);
  expect(addSeasons(old as SaveGame).history).toEqual([]);
});

it("leaves the races of the first season as they were", () => {
  expect(yearSeed(5, 2026)).toBe(5);
  expect(yearSeed(5, 2027)).not.toBe(5);
  expect(yearSeed(5, 2027)).not.toBe(yearSeed(5, 2028));
});
