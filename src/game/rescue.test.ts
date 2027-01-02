import { describe, expect, it } from "vitest";
import { PAID_BACK, RESCUE, TOP_UP } from "@/data/rescue";
import { CALENDAR_2026 } from "@/data/tracks";
import { simulateRace } from "@/sim/race";
import type { RescueTerms, SaveGame } from "@/sim/types";
import { playWinter, POLICIES } from "./autoplay";
import { swapBlock, stepInOffers } from "./driver-swap";
import { createOffers } from "./offers";
import { createOpening, createSaveGame } from "./opening";
import { nextRace } from "./race-day";
import {
  acceptRescue,
  needsRescue,
  rescueAfterRace,
  rescueOffers,
} from "./rescue";
import { settleRace } from "./settle";
import { leftForNextSeason, startWinter } from "./winter";

const MILLION = 1_000_000;
const KINDS: RescueTerms["kind"][] = ["share", "target", "driver"];

function newSave(balance: number, seed = 4): SaveGame {
  const offers = createOffers(seed);
  return {
    ...createSaveGame({
      ...createOpening(seed, "Test Racing"),
      sponsor: offers.sponsors[2].id,
      engine: offers.engines[2].supplier,
      director: offers.directors[2].name,
      drivers: [offers.drivers[6].driver.id, offers.drivers[7].driver.id],
    }),
    balance,
  };
}
const raceOnce = (now: SaveGame) =>
  settleRace(now, simulateRace(nextRace(now)!));
const broke = newSave(-3 * MILLION);

describe("a team that is out of money", () => {
  it("needs a deal only while there are races left", () => {
    expect(needsRescue(broke)).toBe(true);
    expect(needsRescue(newSave(0))).toBe(false);
    expect(
      needsRescue({ ...broke, racesCompleted: CALENDAR_2026.length }),
    ).toBe(false);
  });

  it("gets three offers that stay the same until it picks one", () => {
    const offers = rescueOffers(broke);
    expect(offers.map((o) => o.terms.kind)).toEqual(KINDS);
    expect(new Set(offers.map((o) => o.investor)).size).toBe(3);
    expect(rescueOffers(broke)).toEqual(offers);
    expect(rescueOffers(newSave(1))).toEqual([]);
  });

  it.each(KINDS)("can race on with the %s deal", (kind) => {
    const saved = acceptRescue(broke, kind);
    expect(saved.balance).toBe(RESCUE.float);
    expect(saved.rescue!.owed).toBeCloseTo(
      (RESCUE.float + 3 * MILLION) * (1 + RESCUE.interest),
    );
    expect(needsRescue(saved)).toBe(false);
    expect(acceptRescue(saved, kind)).toBe(saved);
    let now = { ...saved, balance: 0, sponsors: [] };
    for (let i = 0; i < 2; i++) {
      now = { ...raceOnce(now), sponsors: [] };
      expect(now.balance).toBeGreaterThanOrEqual(0);
      expect(now.races.at(-1)!.balance).toBe(now.balance);
    }
    expect(now.races[0].money.some((m) => m.label === TOP_UP)).toBe(true);
    expect(now.rescue!.owed).toBeGreaterThan(saved.rescue!.owed);
  });

  it("gives the seat of the weaker driver to the friend", () => {
    const saved = acceptRescue(broke, "driver");
    const { terms } = saved.rescue!;
    if (terms.kind !== "driver") throw new Error("Another deal");
    const { driverIds } = saved.teams.find((t) => t.id === saved.playerTeamId)!;
    expect(driverIds).toContain(terms.driverId);
    expect(driverIds).not.toContain(terms.instead);
    const [offer] = stepInOffers(saved);
    expect(swapBlock(saved, terms.driverId, offer)).toBe("investor");
  });
});

describe("paying the investor back", () => {
  const owing = (owed: number, terms?: RescueTerms): SaveGame => {
    const saved = acceptRescue(broke, "share");
    return {
      ...saved,
      rescue: { ...saved.rescue!, owed, ...(terms && { terms }) },
    };
  };

  it("takes what the team does not need after a race", () => {
    const { rescue, lines } = rescueAfterRace(
      owing(4 * MILLION),
      [],
      0,
      RESCUE.float + MILLION,
    )!;
    expect(lines).toEqual([{ label: PAID_BACK, amount: -MILLION }]);
    expect(rescue!.owed).toBe(3 * MILLION);
  });

  it("ends the deal once nothing is owed", () => {
    const { rescue, lines } = rescueAfterRace(
      owing(MILLION),
      [],
      0,
      10 * MILLION,
    )!;
    expect(rescue).toBeUndefined();
    expect(lines).toEqual([{ label: PAID_BACK, amount: -MILLION }]);
    const now = raceOnce({ ...owing(1), balance: 30 * MILLION });
    expect(now.rescue).toBeUndefined();
  });

  it("takes a share of the prize money", () => {
    const { lines } = rescueAfterRace(owing(MILLION), [], 400_000, 1)!;
    expect(lines[0].amount).toBe(-400_000 * RESCUE.share);
  });

  it("owes more for a missed target", () => {
    const terms: RescueTerms = {
      kind: "target",
      target: { position: 3, times: 2 },
    };
    const last = {
      ...owing(MILLION, terms),
      racesCompleted: CALENDAR_2026.length - 1,
    };
    const { rescue } = rescueAfterRace(last, [], 0, 1)!;
    expect(rescue).toMatchObject({ missed: true });
    expect(rescue!.owed).toBe(MILLION * (1 + RESCUE.penalty));
  });

  it("takes the rest out of the payout, and is gone by next season", () => {
    const raced = raceOnce(newSave(20 * MILLION));
    const over = { ...raced, racesCompleted: CALENDAR_2026.length };
    const owed: SaveGame = {
      ...over,
      rescue: {
        investor: "Someone",
        terms: { kind: "share", share: RESCUE.share },
        hits: 0,
        owed: MILLION,
      },
    };
    expect(leftForNextSeason(over) - leftForNextSeason(owed)).toBeCloseTo(
      MILLION,
    );
    expect(startWinter(owed).winter).toBeDefined();
    const { save } = playWinter(startWinter(owed), POLICIES.careful);
    expect(save).toMatchObject({ season: 2027, racesCompleted: 0 });
    expect(save.rescue).toBeUndefined();
  });
});
