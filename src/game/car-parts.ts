import { SIMULATOR } from "../data/facilities.ts";
import {
  AFTER_FAILURE,
  AGAIN,
  BASIC_CAR,
  CAR_PARTS,
  DEARER,
  DIRECTOR_PARTS,
  EXPERIENCE,
  MOOD_RISK,
  RISK_LIMITS,
  RUSH,
  WORKSHOP,
  type PartInfo,
} from "../data/car-parts.ts";
import { HAPPY, UNHAPPY } from "../data/morale.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import { rngFor } from "../sim/rng.ts";
import { yearSeed } from "../sim/season.ts";
import type {
  CarPart,
  CarRatings,
  PartBuild,
  PartRecord,
  PartResult,
  SaveGame,
  TechnicalDirector,
} from "../sim/types.ts";
import { prices } from "./prices.ts";
import { roundTo } from "./random.ts";

const BEST = 99;
const limit = (value: number, [low, high]: [number, number]) =>
  Math.max(low, Math.min(high, value));

export const partInfo = (id: CarPart): PartInfo =>
  CAR_PARTS.find((part) => part.id === id)!;

export const noParts = (): Record<CarPart, PartRecord> =>
  Object.fromEntries(
    CAR_PARTS.map(({ id }) => [id, { made: 0, failures: 0 }]),
  ) as Record<CarPart, PartRecord>;

const ownCar = (save: Pick<SaveGame, "teams" | "playerTeamId">): CarRatings =>
  save.teams.find((t) => t.id === save.playerTeamId)!.car;

/**
 * The share of a gain that a car still gets. The better it is already, the
 * less there is to find.
 */
export function roomLeft(rating: keyof CarRatings, value: number): number {
  const share = (BEST - value) / (BEST - BASIC_CAR[rating]);
  return limit(share, [0, 1]) ** 0.6;
}

export interface PartPlan {
  gain: number;
  cost: number;
  research: number;
  races: number;
  risk: number;
}

type PartSave = Pick<
  SaveGame,
  | "teams"
  | "playerTeamId"
  | "parts"
  | "technicalDirector"
  | "facilities"
  | "morale"
>;

/**
 * What a part would take and bring if the team started on it now. Rushing it
 * takes less time, but costs more and fails more often.
 */
export function planPart(
  save: PartSave,
  id: CarPart,
  rushed = false,
): PartPlan {
  const info = partInfo(id);
  const { made, failures } = save.parts[id];
  const level = save.facilities.development;
  const value = ownCar(save)[info.raises];
  const skill = save.technicalDirector.skill - 50;
  const mood = save.morale.development;
  const above = Math.max(0, value - BASIC_CAR[info.raises]);
  const races =
    level >= WORKSHOP.faster.level && info.races >= WORKSHOP.faster.from
      ? info.races - WORKSHOP.faster.races
      : info.races;
  const risk =
    info.risk +
    (rushed ? RUSH.risk : 0) +
    failures * AFTER_FAILURE.risk -
    skill * DIRECTOR_PARTS.risk +
    (mood >= HAPPY ? MOOD_RISK.happy : mood < UNHAPPY ? MOOD_RISK.unhappy : 0);
  return {
    gain:
      info.gain *
      AGAIN.gain ** made *
      (1 + skill * DIRECTOR_PARTS.gain) *
      (level >= WORKSHOP.better.level ? WORKSHOP.better.gain : 1) *
      roomLeft(info.raises, value),
    cost: roundTo(
      info.cost *
        prices.parts *
        (rushed ? RUSH.cost : 1) *
        (1 + made * AGAIN.cost) *
        (1 + above * DEARER[info.raises]) *
        Math.max(0.5, 1 + failures * AFTER_FAILURE.cost),
      10_000,
    ),
    research: info.research,
    races: rushed ? Math.ceil(races * RUSH.races) : races,
    risk: limit(
      risk *
        (level >= WORKSHOP.safer.level ? WORKSHOP.safer.risk : 1) *
        (save.facilities.simulator >= SIMULATOR.parts.level
          ? SIMULATOR.parts.risk
          : 1),
      RISK_LIMITS,
    ),
  };
}

/** How many parts the workshop can develop at once. */
export const mostParts = (save: Pick<SaveGame, "facilities">): number =>
  save.facilities.development >= WORKSHOP.projects.level
    ? WORKSHOP.projects.most
    : 1;

/** Whether there is any time to win by rushing a part. */
export const canRush = (save: PartSave, id: CarPart): boolean =>
  planPart(save, id).races > 1;

export type PartBlock =
  | "building"
  | "quick"
  | "busy"
  | "season-over"
  | "best"
  | "research-and-money"
  | "research"
  | "money";

/** Why the team cannot start on a part now, or null if it can. */
export function partBlock(
  save: SaveGame,
  id: CarPart,
  rushed = false,
): PartBlock | null {
  if (save.partBuilds.some((b) => b.part === id)) return "building";
  if (rushed && !canRush(save, id)) return "quick";
  const plan = planPart(save, id, rushed);
  // It would never be raced.
  if (save.racesCompleted + plan.races >= CALENDAR_2026.length) {
    return "season-over";
  }
  if (plan.gain < 0.05) return "best";
  if (save.partBuilds.length >= mostParts(save)) return "busy";
  const lacksResearch = save.research < plan.research;
  const lacksMoney = save.balance < plan.cost;
  if (lacksResearch && lacksMoney) return "research-and-money";
  if (lacksResearch) return "research";
  return lacksMoney ? "money" : null;
}

/** Pays for a part and starts on it. Does nothing if it is blocked. */
export function startPart(
  save: SaveGame,
  id: CarPart,
  rushed = false,
): SaveGame {
  if (partBlock(save, id, rushed)) return save;
  const { cost, research, races, gain, risk } = planPart(save, id, rushed);
  return {
    ...save,
    version: save.version + 1,
    research: save.research - research,
    balance: save.balance - cost,
    // The player gets what was promised, whatever happens meanwhile.
    partBuilds: [
      ...save.partBuilds,
      {
        part: id,
        races,
        racesLeft: races,
        gain,
        risk,
        ...(rushed && { rushed }),
      },
    ],
  };
}

/** Experience makes a technical director better, a point at a time. */
function experienced(
  director: TechnicalDirector,
  by: number,
): TechnicalDirector {
  const learned = by * Math.max(0, (BEST - director.skill) / 40);
  const experience = (director.experience ?? 0) + learned;
  return experience < 1
    ? { ...director, experience }
    : { ...director, skill: director.skill + 1, experience: experience - 1 };
}

/** One race of work on car parts, and what came out of it. */
export function developParts(
  save: Pick<
    SaveGame,
    | "partBuilds"
    | "parts"
    | "technicalDirector"
    | "seed"
    | "season"
    | "racesCompleted"
  >,
  car: CarRatings,
): Pick<SaveGame, "partBuilds" | "parts" | "technicalDirector"> & {
  car: CarRatings;
  partResults: PartResult[];
} {
  const now = { ...car };
  const parts = { ...save.parts };
  const partBuilds: PartBuild[] = [];
  const partResults: PartResult[] = [];
  let learned = EXPERIENCE.race;
  for (const build of save.partBuilds) {
    const racesLeft = build.racesLeft - 1;
    if (racesLeft > 0) {
      partBuilds.push({ ...build, racesLeft });
      continue;
    }
    const { part, gain, risk } = build;
    const { raises } = partInfo(part);
    const index = CAR_PARTS.findIndex((p) => p.id === part);
    const roll = rngFor(
      yearSeed(save.seed, save.season),
      230,
      save.racesCompleted,
      index,
    )();
    const { made, failures } = parts[part];
    if (roll < risk) {
      parts[part] = { made, failures: failures + 1 };
      partResults.push({ part, gain: 0 });
      learned += EXPERIENCE.failure;
    } else {
      now[raises] = Math.min(BEST, now[raises] + gain);
      parts[part] = { made: made + 1, failures: 0 };
      partResults.push({ part, gain });
      learned += EXPERIENCE.success;
    }
  }
  return {
    car: now,
    parts,
    partBuilds,
    partResults,
    technicalDirector: experienced(save.technicalDirector, learned),
  };
}

/** Brings a save from before car parts up to date. */
export const addParts = (save: SaveGame): SaveGame =>
  save.parts && save.partBuilds
    ? save
    : { ...save, parts: noParts(), partBuilds: [] };
