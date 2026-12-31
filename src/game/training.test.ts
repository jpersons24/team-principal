import { describe, expect, it } from "vitest";
import { SECOND_POINT, TRAINING_COST, TRAINING_RACES } from "@/data/training";
import { simulateRace } from "@/sim/race";
import type { SaveGame } from "@/sim/types";
import { overall } from "./driver-form";
import { createOffers } from "./offers";
import { createOpening, createSaveGame } from "./opening";
import { nextRace } from "./race-day";
import { settleRace } from "./settle";
import {
  addTraining,
  startTraining,
  TRAINED_RATINGS,
  trainingBlock,
  trainingCost,
  trainOn,
} from "./training";

const offers = createOffers(7);
const save: SaveGame = {
  ...createSaveGame({
    ...createOpening(7, "Test Racing"),
    sponsor: offers.sponsors[2].id,
    engine: offers.engines[2].supplier,
    director: offers.directors[1].name,
    drivers: [offers.drivers[0][0].driver.id, offers.drivers[1][3].driver.id],
  }),
  research: 500,
};
const [first, second] = save.teams.find(
  (t) => t.id === save.playerTeamId,
)!.driverIds;
const driverIn = (s: SaveGame, id = first) =>
  s.drivers.find((d) => d.id === id)!;
const race = (s: SaveGame) => settleRace(s, simulateRace(nextRace(s)!));

describe("training", () => {
  it("takes points and money, then raises the rating after some races", () => {
    let now = startTraining(save, first, "wetWeather");
    expect(now.research).toBe(save.research - TRAINING_COST.research);
    expect(now.balance).toBe(save.balance - TRAINING_COST.money);
    for (let i = 1; i < TRAINING_RACES; i++) {
      now = race(now);
      expect(now.training[0].racesLeft).toBe(TRAINING_RACES - i);
    }
    now = race(now);
    expect(now.training).toEqual([]);
    const change = now.races
      .at(-1)!
      .ratingChanges.find((c) => c.reason === "finished training")!;
    expect(change).toMatchObject({ driverId: first, rating: "wetWeather" });
    expect([1, 2]).toContain(change.by);
    const gained =
      driverIn(now).ratings.wetWeather - driverIn(save).ratings.wetWeather;
    expect(gained).toBe(now.driverForm[first].change.wetWeather);
  });

  it("is one program at a time for each driver", () => {
    const one = startTraining(save, first, "pace");
    expect(startTraining(one, first, "racecraft")).toBe(one);
    expect(startTraining(one, second, "pace").training).toHaveLength(2);
    expect(startTraining(save, "ver", "pace")).toBe(save);
  });

  it("costs more every time a driver repeats it", () => {
    const again = { ...startTraining(save, first, "pace"), training: [] };
    const cost = trainingCost(again, first, "pace");
    expect(cost.research).toBeGreaterThan(TRAINING_COST.research);
    expect(cost.money).toBeGreaterThan(TRAINING_COST.money);
    expect(trainingCost(again, first, "racecraft").money).toBe(
      TRAINING_COST.money,
    );
    expect(trainingCost(again, second, "pace").money).toBe(TRAINING_COST.money);
  });

  it("needs points, money, time and room to improve", () => {
    const block = (change: Partial<SaveGame>) =>
      trainingBlock({ ...save, ...change }, first, "pace");
    expect(block({})).toBeNull();
    expect(block({ research: 14 })).toBe("research");
    expect(block({ balance: 0 })).toBe("money");
    expect(block({ research: 0, balance: 0 })).toBe("research-and-money");
    expect(block({ racesCompleted: 20 })).toBeNull();
    expect(block({ racesCompleted: 21 })).toBe("season-over");
    const drivers = save.drivers.map((d) => ({
      ...d,
      potential: overall(d.ratings),
    }));
    expect(block({ drivers })).toBe("potential");
  });

  it("brings a second point more often with a better simulator", () => {
    const share = (simulator: number) => {
      const start = startTraining(save, first, "pace");
      const rounds = 400;
      let doubles = 0;
      for (let seed = 0; seed < rounds; seed++) {
        const { ratingChanges } = trainOn({
          ...start,
          seed,
          training: [{ driverId: first, rating: "pace", racesLeft: 1 }],
          facilities: { ...save.facilities, simulator },
        });
        if (ratingChanges[0].by === 2) doubles++;
      }
      return doubles / rounds;
    };
    expect(share(0)).toBeCloseTo(SECOND_POINT[0], 1);
    expect(share(4)).toBeGreaterThan(share(0) + 0.4);
  });

  it("is added to older saves", () => {
    const old = JSON.parse(JSON.stringify(save));
    delete old.training;
    delete old.trained;
    expect(addTraining(old)).toEqual(save);
    expect(addTraining(save)).toBe(save);
    expect(TRAINED_RATINGS).not.toContain("consistency");
  });
});
