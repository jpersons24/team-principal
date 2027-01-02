import {
  AERO_PER_RACE,
  BUILD_RACES,
  DIRECTOR_RESEARCH,
  FACILITIES,
  FACILITY_LIST,
  HIGHEST_LEVEL,
  MOST_BUILDS,
  PRACTICE,
  PRACTICE_BONUS,
  RESEARCH,
  RESEARCH_COST,
  SIMULATOR,
  SIMULATOR_BONUS,
} from "../data/facilities.ts";
import { roomLeft } from "./car-parts.ts";
import { prices, runningCost } from "./prices.ts";
import { wageBill } from "./staff.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import type {
  CompletedRace,
  FacilityBuild,
  FacilityId,
  RaceEntry,
  RaceResearch,
  Rating,
  ResultRow,
  SaveGame,
  Team,
  Track,
} from "../sim/types.ts";

const BEST = 99;
const raise = (rating: Rating, by: number): Rating =>
  Math.max(rating, Math.min(BEST, rating + by));

// Research points

/** The place a team's cars should manage, going by nothing but the cars. */
export function expectedPlace(
  teams: Team[],
  teamId: string,
  { aeroWeight }: Track,
): number {
  const speed = ({ car }: Team) =>
    car.aero * aeroWeight + car.engine * (1 - aeroWeight);
  const own = speed(teams.find((t) => t.id === teamId)!);
  return 2 * teams.filter((t) => speed(t) > own).length + 2;
}

/** The share a technical director adds to the research points of a race. */
export const directorBoost = (skill: Rating) =>
  (skill / 100) * DIRECTOR_RESEARCH;

/** What the player's team learned in a race. */
export function researchFrom(
  save: Pick<SaveGame, "teams" | "playerTeamId" | "technicalDirector">,
  results: ResultRow[],
  track: Track,
): RaceResearch {
  const own = results.filter((r) => r.teamId === save.playerTeamId);
  const expected = expectedPlace(save.teams, save.playerTeamId, track);
  const sum = (points: (row: ResultRow) => number) =>
    own.reduce((total, row) => total + points(row), 0);
  const distance = Math.round(
    sum((r) => RESEARCH.distance * Math.min(1, r.lapsCompleted / track.laps)),
  );
  const places = sum((r) =>
    r.retired
      ? 0
      : Math.min(
          RESEARCH.mostForPlaces,
          RESEARCH.perPlace * Math.max(0, expected - r.position),
        ),
  );
  const boost = directorBoost(save.technicalDirector.skill);
  const director = Math.round((distance + places) * boost);
  return { expected, distance, places, director };
}

export const researchTotal = ({ distance, places, director }: RaceResearch) =>
  distance + places + director;

// Upgrades

export const NO_FACILITIES: Record<FacilityId, number> = {
  development: 0,
  simulator: 0,
  practice: 0,
};

/** What the next level of a facility takes. Null at the highest level. */
export function nextUpgrade({ facilities }: SaveGame, id: FacilityId) {
  const level = facilities[id];
  if (level >= HIGHEST_LEVEL) return null;
  return {
    level: level + 1,
    research: RESEARCH_COST[level],
    cost: FACILITIES[id].cost[level] * prices.facilities,
    races: BUILD_RACES[level],
  };
}

export type UpgradeBlock =
  | "highest"
  | "season-over"
  | "building"
  | "busy"
  | "research-and-money"
  | "research"
  | "money";

/** Why the next upgrade cannot start now, or null if it can. */
export function upgradeBlock(
  save: SaveGame,
  id: FacilityId,
): UpgradeBlock | null {
  const upgrade = nextUpgrade(save, id);
  if (!upgrade) return "highest";
  if (save.builds.some((build) => build.facility === id)) return "building";
  if (save.racesCompleted >= CALENDAR_2026.length) return "season-over";
  if (save.builds.length >= MOST_BUILDS) return "busy";
  const lacksResearch = save.research < upgrade.research;
  const lacksMoney = save.balance < upgrade.cost;
  if (lacksResearch && lacksMoney) return "research-and-money";
  if (lacksResearch) return "research";
  return lacksMoney ? "money" : null;
}

/** Pays for an upgrade and starts building. Does nothing if it is blocked. */
export function startUpgrade(save: SaveGame, id: FacilityId): SaveGame {
  const upgrade = nextUpgrade(save, id);
  if (!upgrade || upgradeBlock(save, id)) return save;
  return {
    ...save,
    version: save.version + 1,
    research: save.research - upgrade.research,
    balance: save.balance - upgrade.cost,
    builds: [...save.builds, { facility: id, racesLeft: upgrade.races }],
  };
}

/** One race of building work. Returns what was finished too. */
export function buildOn(save: Pick<SaveGame, "facilities" | "builds">): {
  facilities: Record<FacilityId, number>;
  builds: FacilityBuild[];
  finished: FacilityId[];
} {
  const builds = save.builds.map((b) => ({ ...b, racesLeft: b.racesLeft - 1 }));
  const finished = builds
    .filter((b) => b.racesLeft <= 0)
    .map((b) => b.facility);
  const facilities = { ...save.facilities };
  for (const id of finished) facilities[id]++;
  return {
    facilities,
    builds: builds.filter((b) => b.racesLeft > 0),
    finished,
  };
}

// What they do

/** What all facilities add to the bill for each race. */
export const facilityUpkeep = (facilities: Record<FacilityId, number>) =>
  FACILITY_LIST.reduce((sum, f) => sum + f.upkeep * facilities[f.id], 0);

/** The bill for every race: running costs, wages and facilities. */
export const costPerRace = (save: Pick<SaveGame, "facilities" | "people">) =>
  runningCost() + wageBill(save) + facilityUpkeep(save.facilities);

/** The workshop makes the car a little better after every race. */
export function developCar(team: Team, level: number): Team {
  const aero = raise(
    team.car.aero,
    AERO_PER_RACE[level] * roomLeft("aero", team.car.aero),
  );
  return { ...team, car: { ...team.car, aero } };
}

export const practicedCrew = (skill: Rating, level: number) =>
  raise(skill, level * PRACTICE_BONUS);

export const trainedEngineer = (skill: Rating, level: number) =>
  raise(
    skill,
    level * SIMULATOR_BONUS.raceEngineer +
      (level >= SIMULATOR.setups.level ? SIMULATOR.setups.raceEngineer : 0),
  );

export const trainedConsistency = (rating: Rating, level: number) =>
  raise(
    rating,
    level * SIMULATOR_BONUS.consistency +
      (level >= SIMULATOR.motion.level ? SIMULATOR.motion.consistency : 0),
  );

/** One of the player's cars, with all that the facilities do for its race. */
export const withFacilities = (
  entry: RaceEntry,
  { simulator, practice }: Record<FacilityId, number>,
): RaceEntry => ({
  ...entry,
  pitCrew: practicedCrew(entry.pitCrew, practice),
  raceEngineer: trainedEngineer(entry.raceEngineer, simulator),
  ...(practice > 0 && {
    practiced: {
      faster: practice >= PRACTICE.quicker.level ? PRACTICE.quicker.seconds : 0,
      errors: practice >= PRACTICE.cleaner.level ? PRACTICE.cleaner.errors : 1,
    },
  }),
  driver: {
    ...entry.driver,
    ratings: {
      ...entry.driver.ratings,
      consistency: trainedConsistency(
        entry.driver.ratings.consistency,
        simulator,
      ),
    },
  },
});

// Older saves

type OldRace = Omit<
  CompletedRace,
  "research" | "balance" | "facilityNews" | "ratingChanges"
> &
  Partial<CompletedRace>;
type OldSave = Omit<SaveGame, "research" | "facilities" | "builds" | "races"> &
  Partial<SaveGame> & { races: OldRace[] };

/**
 * Brings a save from before facilities up to date. The points for its races so
 * far are paid out now, going by today's cars.
 */
export function addFacilities(save: SaveGame | OldSave): SaveGame {
  if (save.facilities && save.builds && save.research !== undefined) {
    return save as SaveGame;
  }
  let balance = save.balance;
  const races = save.races
    .toReversed()
    .map((race): CompletedRace => {
      const track = CALENDAR_2026.find((t) => t.id === race.trackId)!;
      const after = balance;
      balance -= race.money.reduce((sum, line) => sum + line.amount, 0);
      return {
        ...race,
        balance: after,
        research: researchFrom(save, race.results, track),
        facilityNews: [],
        ratingChanges: race.ratingChanges ?? [],
      };
    })
    .toReversed();
  return {
    ...save,
    races,
    research: races.reduce((sum, r) => sum + researchTotal(r.research), 0),
    facilities: NO_FACILITIES,
    builds: [],
  };
}
