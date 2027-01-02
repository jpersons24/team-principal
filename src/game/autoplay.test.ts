import { describe, expect, it, vi } from "vitest";
import { STARTING_BUDGET } from "@/data/economy";
import { CALENDAR_2026 } from "@/data/tracks";
import { simulateRace } from "@/sim/race";
import type { SaveGame } from "@/sim/types";
import {
  gameStats,
  playGame,
  playWinter,
  POLICIES,
  POLICY_NAMES,
  type Flows,
  type GameResult,
} from "./autoplay";
import { createOffers } from "./offers";
import { createOpening, createSaveGame } from "./opening";
import { nextRace } from "./race-day";
import { settleRace } from "./settle";
import { startWinter } from "./winter";

const refuseAll = vi.hoisted(() => ({ on: false }));
vi.mock("./winter.ts", async (original) => {
  const real = await original<typeof import("./winter")>();
  return {
    ...real,
    chooseForWinter: (...args: Parameters<typeof real.chooseForWinter>) =>
      refuseAll.on ? args[0] : real.chooseForWinter(...args),
  };
});

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const game = playGame(3, POLICIES.balanced, 2);

describe("playing a game", () => {
  it("plays the seasons it was asked for, the same way every time", () => {
    expect(game.seasons.map((s) => s.season)).toEqual([2026, 2027]);
    expect(playGame(3, POLICIES.balanced, 2)).toEqual(game);
  });

  it("accounts for all the money", () => {
    const inSeason = ({ payout, ...rest }: Flows) => {
      expect(payout).toBeGreaterThan(0);
      return sum(Object.values(rest));
    };
    const [first, second] = game.seasons;
    expect(STARTING_BUDGET + inSeason(first.flows)).toBeCloseTo(
      first.balance,
      0,
    );
    expect(
      first.balance + first.flows.payout + inSeason(second.flows),
    ).toBeCloseTo(second.balance, 0);
  });

  it("spends more with a spender than with a careful player", () => {
    const [careful, spender] = (["careful", "spender"] as const).map(
      (name) => playGame(3, POLICIES[name], 1).seasons[0].flows,
    );
    for (const key of ["lineUp", "parts", "facilities"] as const) {
      expect(careful[key]).toBeLessThanOrEqual(0);
      expect(spender[key]).toBeLessThan(careful[key]);
    }
  });
});

describe("the winter", () => {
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
  const first = newSave(1);
  const { races } = settleRace(first, simulateRace(nextRace(first)!));

  /** One race stands in for a season: only money and contracts matter here. */
  function afterSeason(seed: number, balance: number): SaveGame {
    const save = newSave(seed);
    for (const contract of Object.values(save.driverContracts)) {
      contract.seasonsLeft = 3;
      contract.salary = 8_000_000;
    }
    return startWinter({
      ...save,
      racesCompleted: CALENDAR_2026.length,
      races,
      balance,
    });
  }

  it("can always be finished by a team that is not over", () => {
    let over = 0;
    for (let seed = 1; seed <= 10; seed++) {
      for (let balance = -20; balance <= 20; balance += 5) {
        const winter = afterSeason(seed, balance * 1_000_000);
        if (winter.ended) {
          over++;
          continue;
        }
        for (const name of POLICY_NAMES) {
          const { save } = playWinter(winter, POLICIES[name]);
          expect(save).toMatchObject({ season: 2027, racesCompleted: 0 });
        }
      }
    }
    expect(over).toBeGreaterThan(0);
    expect(over).toBeLessThan(90);
  });

  it("says which game got stuck instead of going on forever", () => {
    refuseAll.on = true;
    expect(() => playGame(3, POLICIES.careful, 2)).toThrow(
      /Seed 3 got stuck in or just before season 2027: .*cannot pay/,
    );
    refuseAll.on = false;
  });
});

describe("averages", () => {
  it("go by the games that got that far", () => {
    const [season] = game.seasons;
    const result = (balance: number, place: number) => ({
      ...season,
      balance,
      place,
      flows: season.flows,
    });
    const games: GameResult[] = [
      { seed: 1, seasons: [result(-4, 12)], ended: false },
      { seed: 2, seasons: [result(2, 9), result(7, 8)], ended: false },
      { seed: 3, seasons: [result(10, 6), result(9, 5)], ended: false },
      { seed: 4, seasons: [result(4, 9)], ended: false },
    ];
    const [first, second] = gameStats(games);
    expect(first).toMatchObject({
      games: 4,
      place: 9,
      balance: { median: 3, low: -4, high: 10 },
      inDebt: 0.25,
    });
    expect(second).toMatchObject({ games: 2, place: 6.5, inDebt: 0 });
    expect(gameStats([])).toEqual([]);
  });
});
