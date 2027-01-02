import { describe, expect, it } from "vitest";
import { createReport, simulateRace } from "@/sim/race";
import { rngFor } from "@/sim/rng";
import { RACE_RULES } from "@/sim/rules";
import type { PlanStyle, SaveGame } from "@/sim/types";
import { createOffers } from "./offers";
import { createOpening, createSaveGame } from "./opening";
import { addStop } from "./plan-editor";
import {
  answer,
  callIn,
  cancelCall,
  currentPlan,
  letPast,
  nextRace,
  openDecisions,
  planStart,
  playOn,
  setPace,
  setStints,
  startRace,
  switchPlan,
  tryOut,
  type LiveRace,
} from "./race-day";
import { recordRace, replayRace } from "./race-record";
import { settleRace } from "./settle";

function newSave(seed: number, round = 0): SaveGame {
  const offers = createOffers(seed);
  return {
    ...createSaveGame({
      ...createOpening(seed, "Test Racing"),
      sponsor: offers.sponsors[2].id,
      engine: offers.engines[2].supplier,
      director: offers.directors[2].name,
      drivers: [offers.drivers[6].driver.id, offers.drivers[7].driver.id],
    }),
    facilities: { development: 1, simulator: 2, practice: 3 },
    racesCompleted: round,
  };
}

/** Plays a race as a player who cannot leave the pit wall alone. */
function playBusily(save: SaveGame): LiveRace {
  const setup = nextRace(save)!;
  const rng = rngFor(save.seed, 999);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
  const styles: PlanStyle[] = ["safe", "balanced", "aggressive"];
  const ids = setup.playerDriverIds!;
  const race = startRace(setup, { [ids[0]]: pick(styles) });
  while (!race.over) {
    playOn(race, 60 * rng());
    for (const { id, options } of openDecisions(race)) {
      answer(race, id, pick(options.filter((o) => o !== "retire")));
    }
    const id = pick(ids);
    const roll = rng();
    // What the strategist tries out must not end up in the record.
    if (roll < 0.1) tryOut(race, (copy) => callIn(copy, id, "soft"));
    else if (roll < 0.2) setPace(race, id, pick(["push", "hold", "save"]));
    else if (roll < 0.23) callIn(race, id, pick(["soft", "hard", "medium"]));
    else if (roll < 0.28) cancelCall(race, id);
    else if (roll < 0.33) switchPlan(race, id, pick(styles));
    else if (roll < 0.36) letPast(race, id, rng() < 0.5);
    else if (roll < 0.4 && race.wonAt === null) {
      const plan = currentPlan(race, id);
      const edited = addStop(plan, planStart(race, id).lap - 1);
      if (edited.length > plan.length) setStints(race, id, edited);
    }
  }
  return race;
}

describe("the record of a race", () => {
  it("runs to the same end, whatever the player ordered", () => {
    let withOrders = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const save = newSave(seed, seed);
      const race = playBusily(save);
      const report = createReport(race.state);
      const record = recordRace(race);
      withOrders += record.orders.length;
      const { races } = settleRace(save, report, record);
      // As it comes back from the browser's storage.
      const stored = JSON.parse(JSON.stringify(races[0]));
      expect(replayRace(stored)).toEqual(report);
    }
    expect(withOrders).toBeGreaterThan(100);
  });

  it("is small enough to keep a season of them", () => {
    const record = recordRace(playBusily(newSave(3)));
    expect(JSON.stringify(record).length).toBeLessThan(15_000);
  });

  it("is of no use once the rules or the results are others", () => {
    const save = newSave(2);
    const race = playBusily(save);
    const report = createReport(race.state);
    const record = recordRace(race);
    const settled = settleRace(save, report, record).races[0];
    expect(replayRace(settled)).not.toBeNull();
    expect(replayRace({ ...settled, record: undefined })).toBeNull();
    const rules = RACE_RULES + 1;
    expect(replayRace({ ...settled, record: { ...record, rules } })).toBeNull();
    expect(
      replayRace({ ...settled, results: settled.results.toReversed() }),
    ).toBeNull();
  });
});

// Update these numbers only together with RACE_RULES, or the records in
// players' saves will not match their results any more.
it("still runs races by the same rules", () => {
  const ends = [3, 8, 15].map((round) => {
    const save = newSave(round, round);
    const setup = nextRace({
      ...save,
      facilities: { development: 1, simulator: 0, practice: 0 },
    })!;
    // Written out, as what the buildings do can change without the rules.
    const entries = setup.entries.map((entry) => {
      const seat = setup.playerDriverIds!.indexOf(entry.driver.id);
      if (seat < 0) return entry;
      const { ratings } = entry.driver;
      const consistency = ratings.consistency + 10;
      return {
        ...entry,
        pitCrew: 85,
        raceEngineer: [78, 76][seat],
        driver: { ...entry.driver, ratings: { ...ratings, consistency } },
      };
    });
    const { results, laps } = simulateRace({ ...setup, entries });
    return [
      results.map((r) => r.driverId).join(" "),
      Math.round(results[0].totalTime),
      Math.round(laps.reduce((sum, lap) => sum + lap.tireWear, 0)),
    ];
  });
  expect({ rules: RACE_RULES, ends }).toMatchInlineSnapshot(`
    {
      "ends": [
        [
          "had ant pia nor rus lec sai ham law ver bea oco alb per hul col str ves iwa bot bor lin gas alo",
          5388,
          477,
        ],
        [
          "had ant ver pia rus ham nor law lin col per hul bea bor alb lec oco alo bot ves iwa sai gas str",
          5104,
          457,
        ],
        [
          "rus ant ver had lec ham nor sai pia col hul oco alb law lin gas iwa str per bot ves bea alo bor",
          5843,
          297,
        ],
      ],
      "rules": 1,
    }
  `);
});
