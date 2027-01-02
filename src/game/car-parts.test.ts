import { describe, expect, it } from "vitest";
import { CAR_PARTS } from "@/data/car-parts";
import type { CarPart, SaveGame } from "@/sim/types";
import {
  addParts,
  canRush,
  developParts,
  partBlock,
  planPart,
  startPart,
} from "./car-parts";
import { createOffers } from "./offers";
import { createOpening, createSaveGame } from "./opening";

const offers = createOffers(7);
const START: SaveGame = {
  ...createSaveGame({
    ...createOpening(7, "Test Racing"),
    sponsor: offers.sponsors[2].id,
    engine: offers.engines[2].supplier,
    director: offers.directors[2].name,
    drivers: [offers.drivers[6].driver.id, offers.drivers[7].driver.id],
  }),
  research: 1000,
  balance: 50_000_000,
};
const car = (save: SaveGame) => save.teams.at(-1)!.car;
const withCar = (change: Partial<ReturnType<typeof car>>): SaveGame => ({
  ...START,
  teams: START.teams.with(-1, {
    ...START.teams.at(-1)!,
    car: { ...car(START), ...change },
  }),
});
const workshop = (level: number): SaveGame => ({
  ...START,
  facilities: { ...START.facilities, development: level },
});

describe("a plan for a part", () => {
  it("is better with a skilled technical director", () => {
    const by = (skill: number) =>
      planPart(
        {
          ...START,
          technicalDirector: { ...START.technicalDirector, skill },
        },
        "floor",
      );
    expect(by(80).gain).toBeGreaterThan(by(50).gain);
    expect(by(80).risk).toBeLessThan(by(50).risk);
  });

  it("brings less and costs more for a better car", () => {
    const basic = planPart(START, "floor");
    const good = planPart(withCar({ aero: 90 }), "floor");
    expect(good.gain).toBeLessThan(basic.gain);
    expect(good.cost).toBeGreaterThan(basic.cost);
    expect(partBlock(withCar({ aero: 99 }), "floor")).toBe("best");
  });

  it("gets cheaper and safer after a failure, and dearer after a success", () => {
    const after = (made: number, failures: number) =>
      planPart(
        { ...START, parts: { ...START.parts, floor: { made, failures } } },
        "floor",
      );
    const first = after(0, 0);
    expect(after(0, 1).cost).toBeLessThan(first.cost);
    expect(after(0, 1).risk).toBeLessThan(first.risk);
    expect(after(1, 0).cost).toBeGreaterThan(first.cost);
    expect(after(1, 0).gain).toBeLessThan(first.gain);
  });

  it("gets better with every level of the workshop", () => {
    const plans = [0, 1, 2, 3, 4].map((l) => planPart(workshop(l), "floor"));
    expect(plans[1].races).toBe(plans[0].races - 1);
    expect(plans[3].gain).toBeGreaterThan(plans[2].gain);
    expect(plans[4].risk).toBeCloseTo(plans[3].risk / 2);
  });
});

describe("starting on a part", () => {
  it("takes the points and the money, once", () => {
    const { cost, research, races } = planPart(START, "floor");
    const after = startPart(START, "floor");
    expect(after.balance).toBe(START.balance - cost);
    expect(after.research).toBe(START.research - research);
    expect(after.partBuilds[0]).toMatchObject({ racesLeft: races });
    expect(startPart(after, "floor")).toBe(after);
    expect(partBlock(after, "cooling")).toBe("busy");
  });

  it("works on two parts from workshop level 2", () => {
    const one = startPart(workshop(2), "floor");
    const two = startPart(one, "cooling");
    expect(two.partBuilds).toHaveLength(2);
    expect(partBlock(two, "engine")).toBe("busy");
  });

  it("is refused without points, money or races left", () => {
    expect(partBlock({ ...START, research: 0 }, "floor")).toBe("research");
    expect(partBlock({ ...START, balance: 0 }, "floor")).toBe("money");
    expect(partBlock({ ...START, racesCompleted: 21 }, "floor")).toBe(
      "season-over",
    );
  });
});

describe("rushing a part", () => {
  it("is quicker, but dearer and riskier", () => {
    for (const { id, races } of CAR_PARTS) {
      const calm = planPart(START, id);
      const rushed = planPart(START, id, true);
      expect(rushed.cost).toBeGreaterThan(calm.cost);
      expect(rushed.risk).toBeGreaterThan(calm.risk);
      expect(rushed.gain).toBe(calm.gain);
      expect(canRush(START, id)).toBe(races > 1);
      if (races > 1) expect(rushed.races).toBeLessThan(calm.races);
      else expect(partBlock(START, id, true)).toBe("quick");
    }
  });

  it("pays the rushed price, and remembers it was rushed", () => {
    const { cost, races, risk } = planPart(START, "floor", true);
    const after = startPart(START, "floor", true);
    expect(after.balance).toBe(START.balance - cost);
    expect(after.partBuilds).toEqual([
      expect.objectContaining({ races, racesLeft: races, risk, rushed: true }),
    ]);
    expect(startPart(START, "floor").partBuilds[0]).not.toHaveProperty(
      "rushed",
    );
    expect(startPart(START, "front-wing", true)).toBe(START);
  });

  it("gets a part to the track that would come too late", () => {
    const late = { ...START, racesCompleted: 20 };
    expect(partBlock(late, "floor")).toBe("season-over");
    expect(partBlock(late, "floor", true)).toBeNull();
  });
});

describe("finishing a part", () => {
  it("raises its rating as promised, or fails as often as it said", () => {
    const made = new Map<CarPart, number>();
    const tries = 400;
    for (const { id, raises } of CAR_PARTS) {
      const [build] = startPart(START, id).partBuilds;
      for (let seed = 1; seed <= tries; seed++) {
        const done = developParts(
          { ...START, seed, partBuilds: [{ ...build, racesLeft: 1 }] },
          car(START),
        );
        const [{ gain }] = done.partResults;
        expect(done.car[raises]).toBeCloseTo(car(START)[raises] + gain);
        expect(done.partBuilds).toEqual([]);
        expect(done.parts[id]).toEqual(
          gain > 0 ? { made: 1, failures: 0 } : { made: 0, failures: 1 },
        );
        if (gain > 0) made.set(id, (made.get(id) ?? 0) + 1);
      }
      expect(Math.abs(made.get(id)! / tries - (1 - build.risk))).toBeLessThan(
        0.08,
      );
    }
  });

  it("teaches the technical director", () => {
    let save = START;
    for (let i = 0; i < 20; i++) {
      const [build] = startPart(START, "floor").partBuilds;
      const { technicalDirector } = developParts(
        { ...save, partBuilds: [{ ...build, racesLeft: 1 }] },
        car(START),
      );
      save = { ...save, technicalDirector };
    }
    const gained = save.technicalDirector.skill - START.technicalDirector.skill;
    expect(gained).toBeGreaterThan(3);
    expect(gained).toBeLessThan(12);
  });
});

it("brings older saves up to date", () => {
  const { parts, partBuilds, ...old } = START;
  expect(addParts(old as SaveGame)).toMatchObject({ parts, partBuilds });
});
