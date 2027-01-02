import { describe, expect, it } from "vitest";
import { DRIVER_POOL } from "@/data/drivers";
import { DRIVER_POOL_TYPES } from "@/data/economy";
import { CALENDAR_2026 } from "@/data/tracks";
import { formatMoney } from "@/game/money";
import { createOffers, type Offers } from "@/game/offers";
import {
  budget,
  choose,
  createOpening,
  createSaveGame,
  driverCost,
  dropDriver,
  isComplete,
  shortfall,
  signDriver,
  teamNameProblem,
  type Opening,
} from "@/game/opening";
import { simulateRace } from "@/sim/race";
import { createEntries, simulateSeason } from "@/sim/season";

const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7919);

/** Picks the cheapest (0), middle (0.5) or dearest (1) option everywhere. */
function pick(seed: number, level: number): [Opening, Offers] {
  const offers = createOffers(seed);
  const at = <T>(list: T[], cost: (item: T) => number) =>
    list.toSorted((a, b) => cost(a) - cost(b))[
      Math.round(level * (list.length - 1))
    ];
  // The two cheapest, the two in the middle or the two dearest.
  const byPay = offers.drivers.toSorted((a, b) => a.salary - b.salary);
  const seat = (i: 0 | 1) => byPay[Math.round(level * 4) * 2 + i].driver.id;
  return [
    {
      ...createOpening(seed, "Test Racing"),
      sponsor: offers.sponsors[2].id,
      engine: at(offers.engines, (o) => o.cost).supplier,
      director: at(offers.directors, (o) => o.salary).name,
      drivers: [seat(0), seat(1)],
    },
    offers,
  ];
}

describe("offers", () => {
  it("are the same for the same seed and vary between seeds", () => {
    expect(createOffers(1)).toEqual(createOffers(1));
    expect(createOffers(1).sponsors).not.toEqual(createOffers(2).sponsors);
  });

  it("give five of everything, and one pool of ten drivers", () => {
    expect(Object.keys(DRIVER_POOL_TYPES).toSorted()).toEqual(
      DRIVER_POOL.map((d) => d.id).toSorted(),
    );
    for (const seed of SEEDS) {
      const { sponsors, engines, directors, drivers } = createOffers(seed);
      for (const list of [sponsors, engines, directors]) {
        expect(list).toHaveLength(5);
      }
      expect(new Set(drivers.map((o) => o.driver.id)).size).toBe(10);
      expect(new Set(sponsors.map((o) => o.id)).size).toBe(5);
      const types = drivers
        .toSorted((a, b) => a.driver.ratings.pace - b.driver.ratings.pace)
        .map((o) => o.type);
      expect(types.slice(0, 2)).toEqual(["pay", "pay"]);
      expect(types.slice(-2)).toEqual(["fallen-star", "fallen-star"]);
      // The highest expectations always pay the most.
      const pay = sponsors.map((o) => o.contract.payPerRace);
      expect(pay).toEqual(pay.toSorted((a, b) => a - b));
    }
  });
});

describe("budget", () => {
  it("makes the player trade quality against staying in business", () => {
    for (const seed of SEEDS) {
      const cheap = budget(...pick(seed, 0));
      const middle = budget(...pick(seed, 0.5));
      const dear = budget(...pick(seed, 1));
      // Nearly the whole season, before any prize money.
      expect(cheap.racesFunded).toBeGreaterThan(CALENDAR_2026.length - 3);
      expect(middle.racesFunded).toBeGreaterThan(8);
      expect(middle.racesFunded).toBeLessThan(CALENDAR_2026.length);
      expect(dear.racesFunded).toBeLessThan(5);
      expect(dear.balance).toBeLessThan(middle.balance);
    }
  });

  it("adds up", () => {
    const { lines, balance } = budget(...pick(3, 0.5));
    expect(lines).toHaveLength(6);
    expect(lines.reduce((sum, l) => sum + l.amount, 0)).toBe(balance);
  });

  it("refuses a choice the team cannot pay for", () => {
    const seed = SEEDS.find((s) => budget(...pick(s, 1)).balance < 0)!;
    const [dear, offers] = pick(seed, 1);
    const before = { ...dear, director: null };
    const change = { director: dear.director };
    expect(shortfall(before, change, offers)).toBeGreaterThan(0);
    expect(choose(before, change, offers)).toBe(before);
  });

  it("makes number one status cheaper, even for a driver with backers", () => {
    for (const offer of createOffers(1).drivers) {
      expect(driverCost(offer, true)).toBeLessThan(driverCost(offer, false));
    }
  });
});

describe("the two seats", () => {
  const offers = createOffers(1);
  const opening = createOpening(1, "Test Racing");
  // The first two are of the same type, so they once were for different seats.
  const [a, b, c, d] = offers.drivers.map((o) => o.driver.id);

  it("take any two drivers of the pool, each of them once", () => {
    for (const pair of [
      [a, b],
      [a, c],
      [b, d],
    ]) {
      const one = { ...opening, ...signDriver(opening, pair[0]) };
      const two = { ...one, ...signDriver(one, pair[1]) };
      expect(two.drivers).toEqual(pair);
      expect(signDriver(two, offers.drivers[9].driver.id)).toBeNull();
    }
  });

  it("open up again, and a promise goes with the driver it was made to", () => {
    const both: Opening = { ...opening, drivers: [a, c], numberOne: 1 };
    expect(dropDriver(both, c)).toEqual({
      drivers: [a, null],
      numberOne: null,
    });
    expect(dropDriver(both, a)).toEqual({ drivers: [null, c], numberOne: 1 });
    const left = { ...both, ...dropDriver(both, a) };
    expect(signDriver(left, d)).toEqual({ drivers: [d, c] });
  });

  it("can open up even if the driver brought the money that was spent", () => {
    const pay = offers.drivers.find((o) => o.salary < 0)!;
    const [dear] = pick(1, 1);
    const before: Opening = { ...dear, drivers: [pay.driver.id, null] };
    const change = dropDriver(before, pay.driver.id);
    expect(choose(before, change, offers).drivers).toEqual([null, null]);
  });
});

describe("team name", () => {
  it("must be a sensible length and not a rival's", () => {
    expect(teamNameProblem("  Test Racing ")).toBeNull();
    expect(teamNameProblem("  a ")).toMatch(/at least/);
    expect(teamNameProblem("x".repeat(31))).toMatch(/fewer/);
    expect(teamNameProblem("ferrari")).toMatch(/already/);
  });
});

describe("createSaveGame", () => {
  it("needs a finished checklist", () => {
    const opening = createOpening(1, "Test Racing");
    expect(isComplete(opening, createOffers(1))).toBe(false);
    expect(() => createSaveGame(opening)).toThrow(/not finished/);
  });

  it("gives a team that can race", () => {
    const [opening, offers] = pick(1, 0.5);
    const save = createSaveGame({ ...opening, numberOne: 0 });
    expect(isComplete(opening, offers)).toBe(true);
    expect(save.teams).toHaveLength(12);
    const [first, second] = opening.drivers as [string, string];
    expect(save.morale.drivers[second]).toBeLessThan(
      save.morale.drivers[first],
    );
    const report = simulateRace({
      seed: 1,
      track: CALENDAR_2026[0],
      entries: createEntries(save.teams, save.drivers),
      playerDriverIds: [first, second],
    });
    expect(report.results).toHaveLength(24);
  });
});

describe("sponsor targets", () => {
  it("get harder as the pay goes up, but stay possible", () => {
    const seasons = 40;
    const met = [0, 0, 0, 0, 0];
    for (let seed = 1; seed <= seasons; seed++) {
      const [opening, offers] = pick(seed, 0.5);
      const save = createSaveGame(opening);
      const { races } = simulateSeason({
        seed,
        teams: save.teams,
        drivers: save.drivers,
        calendar: CALENDAR_2026,
        playerTeamId: save.playerTeamId,
      });
      offers.sponsors.forEach(({ contract }, i) => {
        const { position, times } = contract.renewalCondition;
        const count = races
          .slice(0, contract.lengthInRaces)
          .flatMap((race) => race.results)
          .filter(
            (r) =>
              r.teamId === save.playerTeamId &&
              !r.retired &&
              r.position <= position,
          ).length;
        if (count >= times) met[i] += 1 / seasons;
      });
    }
    const [safe, , balanced, ambitious, highStakes] = met;
    expect(safe).toBeGreaterThan(0.9);
    expect(balanced).toBeGreaterThan(ambitious);
    expect(ambitious).toBeGreaterThan(highStakes);
    expect(highStakes).toBeGreaterThan(0.08);
    expect(highStakes).toBeLessThan(0.5);
    // This simulates 920 races, which takes a while on a slow computer.
  }, 60_000);
});

describe("formatMoney", () => {
  it("is short and signed", () => {
    expect(formatMoney(17_000_000)).toBe("$17M");
    expect(formatMoney(1_250_000)).toBe("$1.25M");
    expect(formatMoney(650_000)).toBe("$650K");
    expect(formatMoney(-3_400_000)).toBe("−$3.4M");
  });
});
