import { STARTING_MORALE } from "../data/economy.ts";
import { PRACTICE } from "../data/facilities.ts";
import {
  BOND,
  CANDIDATES,
  CREW_NAMES,
  CREW_TRAINING,
  LET_GO_MORALE,
  MARKET_RACES,
  MOST_SKILL,
  ROLE_LIST,
  SIGNING_RACES,
  STAFF_EXPERIENCE,
  STAFF_NAMES,
  STAFF_ROLES,
  STARTING_STAFF,
  TRAIT_SPEED,
  TRAITS,
  WAGE_GROWTH,
} from "../data/staff.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import { rngFor } from "../sim/rng.ts";
import { yearSeed } from "../sim/season.ts";
import type {
  Bond,
  RaceEntry,
  RaceStaff,
  Rating,
  SaveGame,
  StaffChange,
  StaffMember,
  StaffRole,
  StaffTrait,
} from "../sim/types.ts";
import { prices } from "./prices.ts";
import { between, roundTo, shuffle } from "./random.ts";

// The people who work on race day: a strategist, two race engineers and the
// pit crew. Each can be replaced between races, and gets better with every one.

type StaffSave = Pick<SaveGame, "teams" | "playerTeamId">;

const limit = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));

const ownTeam = (save: StaffSave) =>
  save.teams.find((t) => t.id === save.playerTeamId)!;

/** The mood that a role has a part in. */
export const moodOf = (role: StaffRole) =>
  role === "pit-crew" ? "pitCrew" : "raceTeam";

const inStaff = (staff: RaceStaff, role: StaffRole): Rating => {
  switch (role) {
    case "strategist":
      return staff.strategist;
    case "engineer-1":
      return staff.raceEngineers[0];
    case "engineer-2":
      return staff.raceEngineers[1];
    case "pit-crew":
      return staff.pitCrew;
  }
};

export const skillOf = (save: StaffSave, role: StaffRole): Rating =>
  inStaff(ownTeam(save).staff, role);

function withSkill(staff: RaceStaff, role: StaffRole, skill: Rating) {
  const [first, second] = staff.raceEngineers;
  switch (role) {
    case "strategist":
      return { ...staff, strategist: skill };
    case "engineer-1":
      return { ...staff, raceEngineers: [skill, second] as [Rating, Rating] };
    case "engineer-2":
      return { ...staff, raceEngineers: [first, skill] as [Rating, Rating] };
    case "pit-crew":
      return { ...staff, pitCrew: skill };
  }
}

/** The teams, with another skill for one of the player's people. */
export const setSkill = (
  save: StaffSave,
  role: StaffRole,
  skill: Rating,
): SaveGame["teams"] =>
  save.teams.map((team) =>
    team.id === save.playerTeamId
      ? { ...team, staff: withSkill(team.staff, role, limit(skill, 1, 99)) }
      : team,
  );

// Pay

/** What someone this good usually earns for each race. */
export const usualWage = (role: StaffRole, skill: Rating): number =>
  roundTo(
    STAFF_ROLES[role].wage * (skill / 60) ** WAGE_GROWTH * prices.salaries,
    5_000,
  );

/** What everyone on race day earns together for each race. */
export const wageBill = ({ people }: Pick<SaveGame, "people">): number =>
  ROLE_LIST.reduce((sum, role) => sum + people[role].wage, 0);

/** Who a new team begins with. */
export const startingPeople = (): SaveGame["people"] =>
  Object.fromEntries(
    ROLE_LIST.map((role) => {
      const person = STARTING_STAFF[role];
      const wage = person.wage * prices.salaries;
      return [role, { ...person, wage, experience: 0 }];
    }),
  ) as SaveGame["people"];

/** In the winter, people who got better ask for what others would pay them. */
export const winterWages = (save: SaveGame): SaveGame["people"] =>
  Object.fromEntries(
    ROLE_LIST.map((role) => {
      const person = save.people[role];
      const wage =
        person.trait === "loyal"
          ? person.wage
          : Math.max(person.wage, usualWage(role, skillOf(save, role)));
      return [role, { ...person, wage }];
    }),
  ) as SaveGame["people"];

// Hiring

export interface Candidate extends Omit<StaffMember, "experience"> {
  skill: Rating;
  /** Paid once, on top of the wage. */
  signingFee: number;
}

/** Races until other people are looking for a job. */
export const marketRaces = ({ racesCompleted }: SaveGame) =>
  MARKET_RACES - (racesCompleted % MARKET_RACES);

/** Five people who want the job, from worst to best. */
export function candidates(save: SaveGame, role: StaffRole): Candidate[] {
  const index = ROLE_LIST.indexOf(role);
  const month = Math.floor(save.racesCompleted / MARKET_RACES);
  const seed = yearSeed(save.seed, save.season);
  const rng = rngFor(seed, 240, month, index);
  const isCrew = role === "pit-crew";
  // Each job has its own names, so nobody applies for two at once.
  const names = shuffle(
    isCrew ? CREW_NAMES : STAFF_NAMES,
    rngFor(seed, 241, month),
  ).filter((_, i) => isCrew || i % 3 === index);
  const hired = new Set(ROLE_LIST.map((r) => save.people[r].name));
  const free = names.filter((name) => !hired.has(name));
  const traits = shuffle(
    (Object.keys(TRAITS) as StaffTrait[]).map((trait) =>
      trait === "warm" && !role.startsWith("engineer") ? "none" : trait,
    ),
    rng,
  );
  return CANDIDATES.skills.map((middle, i) => {
    const { spread } = CANDIDATES;
    const skill = Math.round(between(rng, middle - spread, middle + spread));
    const wage = roundTo(
      usualWage(role, skill) * between(rng, 0.9, 1.1),
      5_000,
    );
    return {
      name: free[i],
      skill,
      wage,
      trait: traits[i],
      signingFee: wage * SIGNING_RACES,
    };
  });
}

export type HireBlock = "season-over" | "money";

const seasonOver = ({ racesCompleted }: SaveGame) =>
  racesCompleted >= CALENDAR_2026.length;

export function hireBlock(save: SaveGame, fee: number): HireBlock | null {
  if (seasonOver(save)) return "season-over";
  return save.balance < fee ? "money" : null;
}

/** Signs someone for a job. Whoever had it leaves. */
export function hire(save: SaveGame, role: StaffRole, name: string): SaveGame {
  const person = candidates(save, role).find((c) => c.name === name);
  if (!person || hireBlock(save, person.signingFee)) return save;
  const { skill, signingFee, wage, trait } = person;
  const group = moodOf(role);
  return {
    ...save,
    version: save.version + 1,
    balance: save.balance - signingFee,
    teams: setSkill(save, role, skill),
    people: { ...save.people, [role]: { name, wage, trait, experience: 0 } },
    bonds: withoutBond(save.bonds, role),
    ...(role === "pit-crew" && { crewTraining: 0 }),
    morale: {
      ...save.morale,
      // A whole new crew brings its own mood.
      [group]:
        role === "pit-crew"
          ? STARTING_MORALE
          : limit(save.morale[group] + LET_GO_MORALE, 0, 100),
    },
  };
}

// Engineers and their drivers

const SEATS: Partial<Record<StaffRole, 0 | 1>> = {
  "engineer-1": 0,
  "engineer-2": 1,
};
export const seatOf = (role: StaffRole) => SEATS[role] ?? null;
const ENGINEERS = ["engineer-1", "engineer-2"] as const;

/** A new engineer has to get to know the driver from the start. */
export function withoutBond(
  bonds: SaveGame["bonds"],
  role: StaffRole,
): SaveGame["bonds"] {
  const seat = seatOf(role);
  return seat === null ? bonds : (bonds.with(seat, null) as SaveGame["bonds"]);
}

/** How well the engineer in a seat knows who drives there now. */
export function bondIn(
  save: StaffSave & Pick<SaveGame, "bonds">,
  seat: 0 | 1,
): Rating {
  const bond = save.bonds[seat];
  return bond?.driverId === ownTeam(save).driverIds[seat] ? bond.value : 0;
}

/** Engineer skill that comes from knowing the driver. */
export const bondBonus = (bond: Rating) => Math.round((bond / 100) * BOND.most);

/** One of the player's cars, with what its engineer knows of the driver. */
export function withBond(
  entry: RaceEntry,
  save: StaffSave & Pick<SaveGame, "bonds">,
): RaceEntry {
  const seat = ownTeam(save).driverIds.indexOf(entry.driver.id) as 0 | 1;
  const skill = entry.raceEngineer + bondBonus(bondIn(save, seat));
  return { ...entry, raceEngineer: limit(skill, 0, 99) };
}

/** A driver who explains what the car does is easier to get to know. */
const bondSpeed = (feedback: Rating) => 0.5 + feedback / 150;

// Practice

export type CrewTrainingBlock = "training" | "best" | "season-over" | "money";

/** Why the crew cannot start extra practice now, or null if it can. */
export function crewTrainingBlock(save: SaveGame): CrewTrainingBlock | null {
  if (save.crewTraining > 0) return "training";
  if (save.racesCompleted + CREW_TRAINING.races >= CALENDAR_2026.length) {
    return "season-over";
  }
  if (skillOf(save, "pit-crew") >= MOST_SKILL) return "best";
  return save.balance < crewTrainingCost() ? "money" : null;
}

export const crewTrainingCost = () => CREW_TRAINING.money * prices.training;

export const trainCrew = (save: SaveGame): SaveGame =>
  crewTrainingBlock(save)
    ? save
    : {
        ...save,
        version: save.version + 1,
        balance: save.balance - crewTrainingCost(),
        crewTraining: CREW_TRAINING.races,
      };

// After a race

/** Everyone learns from a race, and engineers get to know their drivers. */
export function staffAfterRace(
  save: Pick<
    SaveGame,
    | "teams"
    | "playerTeamId"
    | "people"
    | "bonds"
    | "crewTraining"
    | "drivers"
    | "facilities"
  >,
): Pick<SaveGame, "teams" | "people" | "bonds" | "crewTraining"> & {
  staffChanges: StaffChange[];
} {
  const people = { ...save.people };
  const staffChanges: StaffChange[] = [];
  let { teams } = save;
  const crewTraining = Math.max(0, save.crewTraining - 1);
  for (const role of ROLE_LIST) {
    const before = skillOf(save, role);
    const person = people[role];
    const isCrew = role === "pit-crew";
    const speed =
      (person.trait === "learner" ? TRAIT_SPEED : 1) *
      (isCrew && save.facilities.practice >= PRACTICE.learning.level
        ? PRACTICE.learning.speed
        : 1);
    let skill = before;
    let experience =
      person.experience +
      STAFF_EXPERIENCE * speed * Math.max(0, (MOST_SKILL - before) / 40);
    if (experience >= 1) {
      skill++;
      experience--;
    }
    if (isCrew && save.crewTraining === 1) {
      skill = Math.max(
        skill,
        Math.min(MOST_SKILL, skill + CREW_TRAINING.skill),
      );
    }
    people[role] = { ...person, experience };
    if (skill === before) continue;
    teams = setSkill({ ...save, teams }, role, skill);
    staffChanges.push({ role, by: skill - before });
  }
  const { driverIds } = ownTeam(save);
  const bonds = ENGINEERS.map((role, seat): Bond => {
    const driverId = driverIds[seat];
    const driver = save.drivers.find((d) => d.id === driverId)!;
    const gained =
      BOND.perRace *
      bondSpeed(driver.ratings.feedback) *
      (people[role].trait === "warm" ? TRAIT_SPEED : 1);
    const value = bondIn(save, seat as 0 | 1) + gained;
    return { driverId, value: Math.min(100, value) };
  }) as [Bond, Bond];
  return { teams, people, bonds, crewTraining, staffChanges };
}

/**
 * Brings a save from before staff had names up to date. Their skills are as
 * they were, and the wages were part of the running costs already.
 */
export const addStaff = (save: SaveGame): SaveGame =>
  save.people
    ? save
    : {
        ...save,
        people: startingPeople(),
        bonds: [null, null],
        crewTraining: 0,
        inbox: [],
      };
