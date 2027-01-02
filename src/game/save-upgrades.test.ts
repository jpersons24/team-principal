import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { simulateRace } from "@/sim/race";
import type { SaveGame } from "@/sim/types";
import { createOffers } from "./offers";
import { createOpening, createSaveGame } from "./opening";
import { nextRace } from "./race-day";
import {
  BROKEN_SAVE,
  NEWER_SAVE,
  SAVE_SCHEMA,
  upgradeSave,
} from "./save-upgrades";
import { settleRace } from "./settle";
import { startingPeople } from "./staff";
import { playWinter, POLICIES } from "./autoplay";
import { winterBudget, winterOffers } from "./winter";

// Real saves, written by the game before its saves had steps. Add one for each
// schema that has been live, and never change them.
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"),
  ) as SaveGame;

function upgraded(value: unknown): SaveGame {
  const save = upgradeSave(value);
  if (typeof save === "string") throw new Error(`The save is ${save}.`);
  return save;
}

function newSave(): SaveGame {
  const offers = createOffers(4);
  return createSaveGame({
    ...createOpening(4, "Test Racing"),
    sponsor: offers.sponsors[2].id,
    engine: offers.engines[2].supplier,
    director: offers.directors[2].name,
    drivers: [offers.drivers[6].driver.id, offers.drivers[7].driver.id],
  });
}

const raceOnce = (save: SaveGame) =>
  settleRace(save, simulateRace(nextRace(save)!));

/** What schema 4 brought. */
const added = {
  people: startingPeople(),
  bonds: [null, null],
  crewTraining: 0,
  inbox: [],
};

describe("upgrading a save", () => {
  it("plays on from the middle of a season", () => {
    const old = fixture("schema-1-season");
    const save = upgraded(old);
    expect(save).toEqual({ ...old, ...added, schema: SAVE_SCHEMA });
    expect(save.partBuilds).toHaveLength(1);
    const next = raceOnce(save);
    expect(next.racesCompleted).toBe(4);
    expect(next.races.slice(0, 3)).toEqual(old.races);
  });

  it("plays on from the middle of a winter", () => {
    const old = fixture("schema-1-winter");
    const save = upgraded(old);
    expect(save).toEqual({ ...old, ...added, schema: SAVE_SCHEMA });
    expect(save.winter!.sponsor).not.toBeNull();
    const offers = winterOffers(save);
    expect(offers.sponsors.map((o) => o.id)).toContain(save.winter!.sponsor);
    expect(winterBudget(save, offers).balance).toBeTypeOf("number");
  });

  it("leaves a season from before teams could end as it was", () => {
    const old = fixture("schema-2-season");
    const save = upgraded(old);
    expect(save).toEqual({ ...old, ...added, schema: SAVE_SCHEMA });
    expect(raceOnce(save).racesCompleted).toBe(3);
  });

  it("lets a broke team finish the winter it was already in", () => {
    const old = fixture("schema-2-winter");
    const save = upgraded(old);
    expect(save.balance).toBeGreaterThan(old.balance);
    expect(save).toEqual({
      ...old,
      ...added,
      schema: SAVE_SCHEMA,
      balance: save.balance,
    });
    const { save: next } = playWinter(save, POLICIES.careful);
    expect(next).toMatchObject({ season: 2027, racesCompleted: 0 });
  });

  it("gives the people of an older save their names, at the same cost", () => {
    const old = fixture("schema-3-season");
    const save = upgraded(old);
    expect(save).toEqual({ ...old, ...added, schema: SAVE_SCHEMA });
    const bill = ({ money }: SaveGame["races"][number]) =>
      money
        .filter((m) => ["Running costs", "Staff wages"].includes(m.label))
        .reduce((sum, m) => sum + m.amount, 0);
    const { races } = raceOnce(save);
    expect(bill(races[3])).toBeCloseTo(bill(races[2]), 0);
  });

  it("fills in what the first saves did not have", () => {
    const save = raceOnce(newSave());
    const [race] = save.races;
    const added = new Set([
      ...["facilities", "builds", "research", "driverForm", "training"],
      ...["trained", "parts", "partBuilds", "history"],
      ...["people", "bonds", "crewTraining", "inbox"],
    ]);
    const first = Object.fromEntries(
      Object.entries(save).filter(([key]) => !added.has(key)),
    );
    const { trackId, results, money, sponsorNews } = race;
    const after = upgraded({
      ...first,
      schema: 1,
      races: [{ trackId, results, money, sponsorNews }],
    });
    expect(Object.keys(after).toSorted()).toEqual(Object.keys(save).toSorted());
    expect(raceOnce(after).racesCompleted).toBe(2);
  });

  it("leaves a save of today as it is", () => {
    const save = newSave();
    expect(save.schema).toBe(SAVE_SCHEMA);
    expect(upgradeSave(save)).toBe(save);
  });

  it("does not touch a save from a newer version", () => {
    expect(upgradeSave({ schema: SAVE_SCHEMA + 1 })).toBe(NEWER_SAVE);
  });

  it("says when a save makes no sense", () => {
    const save = newSave();
    for (const value of [
      undefined,
      null,
      "save",
      [],
      {},
      { schema: 0 },
      { schema: "2" },
      { ...save, races: undefined },
      { ...save, racesCompleted: 3 },
      { ...save, schema: 1, teams: [], facilities: undefined, races: [{}] },
    ]) {
      expect(upgradeSave(value)).toBe(BROKEN_SAVE);
    }
  });
});
