import { describe, expect, it } from "vitest";
import { CREW_TRAINING, ROLE_LIST, SIGNING_RACES } from "@/data/staff";
import { CALENDAR_2026 } from "@/data/tracks";
import { simulateRace } from "@/sim/race";
import type { SaveGame, StaffRole } from "@/sim/types";
import { payOff, stepInOffers, swapBlock, swapDriver } from "./driver-swap";
import { createOffers } from "./offers";
import { createOpening, createSaveGame } from "./opening";
import { nextRace } from "./race-day";
import { settleRace } from "./settle";
import {
  bondIn,
  candidates,
  crewTrainingBlock,
  hire,
  hireBlock,
  setSkill,
  skillOf,
  staffAfterRace,
  trainCrew,
  usualWage,
  wageBill,
  winterWages,
} from "./staff";

function newSave(seed = 4): SaveGame {
  const offers = createOffers(seed);
  return {
    ...createSaveGame({
      ...createOpening(seed, "Test Racing"),
      sponsor: offers.sponsors[2].id,
      engine: offers.engines[2].supplier,
      director: offers.directors[2].name,
      drivers: [offers.drivers[6].driver.id, offers.drivers[7].driver.id],
    }),
    balance: 50_000_000,
  };
}
const save = newSave();
const raceOnce = (now: SaveGame) =>
  settleRace(now, simulateRace(nextRace(now)!));
const own = (now: SaveGame) =>
  now.teams.find((t) => t.id === now.playerTeamId)!;
const best = (now: SaveGame, role: StaffRole) => candidates(now, role).at(-1)!;

describe("hiring", () => {
  it("offers five people for each job, who do not change until the market does", () => {
    for (const role of ROLE_LIST) {
      for (const racesCompleted of [0, 4, 9, 22]) {
        const list = candidates({ ...save, racesCompleted }, role);
        expect(new Set(list.map((c) => c.name)).size).toBe(5);
        for (const { name, wage, skill } of list) {
          expect(name).toBeTruthy();
          expect(wage).toBeGreaterThan(0);
          expect(skill).toBeGreaterThan(40);
        }
      }
      const at = (racesCompleted: number) =>
        candidates({ ...save, racesCompleted }, role);
      expect(at(3)).toEqual(at(0));
      expect(at(4)).not.toEqual(at(0));
    }
    const names = ROLE_LIST.flatMap((role) =>
      candidates(save, role).map((c) => c.name),
    );
    expect(new Set(names).size).toBe(names.length);
  });

  it("costs a fee once and a wage in every race", () => {
    const person = best(save, "strategist");
    const after = hire(save, "strategist", person.name);
    expect(after.balance).toBe(save.balance - person.wage * SIGNING_RACES);
    expect(skillOf(after, "strategist")).toBe(person.skill);
    expect(after.people.strategist.name).toBe(person.name);
    expect(wageBill(after) - wageBill(save)).toBeCloseTo(
      person.wage - save.people.strategist.wage,
      0,
    );
    expect(after.morale.raceTeam).toBeLessThan(save.morale.raceTeam);
    const { money } = raceOnce(after).races[0];
    expect(money).toContainEqual({
      label: "Staff wages",
      amount: -wageBill(after),
    });
    expect(candidates(after, "strategist").map((c) => c.name)).not.toContain(
      person.name,
    );
  });

  it("is refused without the money, or once the season is over", () => {
    const { name, signingFee } = best(save, "pit-crew");
    const poor = { ...save, balance: signingFee - 1 };
    expect(hireBlock(poor, signingFee)).toBe("money");
    expect(hire(poor, "pit-crew", name)).toBe(poor);
    const late = { ...save, racesCompleted: CALENDAR_2026.length };
    expect(hireBlock(late, 0)).toBe("season-over");
  });

  it("shows up on the grid", () => {
    const entries = (now: SaveGame) =>
      nextRace(now)!.entries.filter((e) => e.teamId === now.playerTeamId);
    const before = entries(save);
    const after = entries(
      ROLE_LIST.reduce(
        (now, role) => hire(now, role, best(now, role).name),
        save,
      ),
    );
    for (const key of ["strategist", "raceEngineer", "pitCrew"] as const) {
      for (const i of [0, 1]) {
        expect(after[i][key]).toBeGreaterThan(before[i][key] + 10);
      }
    }
  });
});

describe("getting better", () => {
  it("takes a few races for a point, and longer for someone good", () => {
    const seasonFrom = (skill: number) => {
      let now: SaveGame = {
        ...save,
        teams: setSkill(save, "strategist", skill),
      };
      for (let i = 0; i < 23; i++) now = { ...now, ...staffAfterRace(now) };
      return skillOf(now, "strategist") - skill;
    };
    expect(seasonFrom(60)).toBeGreaterThanOrEqual(1);
    expect(seasonFrom(60)).toBeLessThanOrEqual(4);
    expect(seasonFrom(88)).toBe(0);
  });

  it("raises wages in the winter, but not for the loyal", () => {
    const teams = setSkill(save, "strategist", 75);
    const grown = { ...save, teams };
    expect(winterWages(grown).strategist.wage).toBe(
      usualWage("strategist", 75),
    );
    const loyal = {
      ...grown,
      people: {
        ...save.people,
        strategist: { ...save.people.strategist, trait: "loyal" as const },
      },
    };
    expect(winterWages(loyal).strategist.wage).toBe(
      save.people.strategist.wage,
    );
  });

  it("lets the crew practice for skill, at a cost to their mood", () => {
    let now = trainCrew(save);
    expect(now.balance).toBe(save.balance - CREW_TRAINING.money);
    expect(crewTrainingBlock(now)).toBe("training");
    expect(trainCrew(now)).toBe(now);
    for (let i = 0; i < CREW_TRAINING.races; i++) {
      now = raceOnce(now);
      expect(
        now.races
          .at(-1)!
          .moraleChanges!.find((c) => c.group === "pitCrew")!
          .reasons.map((r) => r.by),
      ).toContain(CREW_TRAINING.mood);
    }
    expect(now.crewTraining).toBe(0);
    expect(skillOf(now, "pit-crew") - skillOf(save, "pit-crew")).toBe(
      CREW_TRAINING.skill,
    );
    expect(now.races.at(-1)!.staffChanges).toContainEqual({
      role: "pit-crew",
      by: CREW_TRAINING.skill,
    });
  });
});

describe("an engineer and their driver", () => {
  it("get closer with every race, until one of them leaves", () => {
    const later = raceOnce(raceOnce(save));
    expect(bondIn(save, 0)).toBe(0);
    expect(bondIn(later, 0)).toBeGreaterThan(5);
    const replaced = hire(later, "engineer-1", best(later, "engineer-1").name);
    expect(bondIn(replaced, 0)).toBe(0);
    expect(bondIn(replaced, 1)).toBe(bondIn(later, 1));
    const [first] = own(later).driverIds;
    const swapped = swapDriver(later, first, stepInOffers(later)[0].driver.id);
    expect(bondIn(swapped, 0)).toBe(0);
  });
});

describe("replacing a driver during the season", () => {
  it("pays off the old one and signs the new one until the end of it", () => {
    const half = { ...save, racesCompleted: 11 };
    const [first, second] = own(half).driverIds;
    const offer = stepInOffers(half).at(-1)!;
    const id = offer.driver.id;
    const after = swapDriver(half, first, id);
    expect(own(after).driverIds).toEqual([id, second]);
    expect(after.balance).toBe(
      half.balance - payOff(half, first) - offer.salary,
    );
    expect(Object.keys(after.driverContracts).toSorted()).toEqual(
      [id, second].toSorted(),
    );
    expect(after.driverContracts[id].seasonsLeft).toBe(1);
    expect(after.morale.drivers[second]).toBeLessThan(
      half.morale.drivers[second],
    );
    expect(nextRace(after)!.playerDriverIds).toEqual([id, second]);
  });

  it("never brings in money", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const now = newSave(seed);
      for (const offer of stepInOffers(now)) {
        expect(offer.salary).toBeGreaterThanOrEqual(0);
      }
      for (const id of own(now).driverIds) {
        expect(payOff(now, id)).toBeGreaterThan(0);
      }
    }
  });

  it("is refused without the money, and before the last race", () => {
    const [first] = own(save).driverIds;
    const offer = stepInOffers(save)[0];
    expect(swapBlock({ ...save, balance: 0 }, first, offer)).toBe("money");
    const last = { ...save, racesCompleted: CALENDAR_2026.length - 1 };
    expect(swapBlock(last, first, offer)).toBe("too-late");
    expect(swapDriver(save, "nobody", offer.driver.id)).toBe(save);
  });

  it("still gets to the end of the season and into the winter", () => {
    const [, second] = own(save).driverIds;
    const now = swapDriver(save, second, stepInOffers(save)[2].driver.id);
    expect(raceOnce(raceOnce(now)).racesCompleted).toBe(2);
  });
});
