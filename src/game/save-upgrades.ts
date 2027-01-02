import type { SaveGame } from "../sim/types.ts";
import { addParts } from "./car-parts.ts";
import { addDriverForm } from "./driver-form.ts";
import { addFacilities } from "./facilities.ts";
import { addStaff } from "./staff.ts";
import { addTraining } from "./training.ts";
import { addSeasons, finishOldWinters } from "./winter.ts";

/**
 * To change the shape of a save: raise this and the number in `SaveGame`, and
 * add a step to the end of the list below. Steps that are out never change.
 */
export const SAVE_SCHEMA = 4 satisfies SaveGame["schema"];

/**
 * Each step brings a save to the next schema, starting from schema 1. What
 * comes in is older than its type says, so steps must check what is there.
 */
const STEPS: ((save: SaveGame) => SaveGame)[] = [
  // Saves with schema 1 come from several versions, each with more in it.
  (save) =>
    addParts(addSeasons(addTraining(addDriverForm(addFacilities(save))))),
  // Teams can end since schema 3, but not in a winter that is under way.
  (save) => finishOldWinters(addStaff(save)),
  // The people on race day have names and wages since schema 4.
  addStaff,
];

/** A save from a version of the game that is newer than this one. */
export const NEWER_SAVE = "newer";
/** A save that makes no sense. */
export const BROKEN_SAVE = "broken";
export type SaveProblem = typeof NEWER_SAVE | typeof BROKEN_SAVE;

const looksRight = (save: SaveGame) =>
  Number.isInteger(save.seed) &&
  Number.isFinite(save.balance) &&
  Array.isArray(save.sponsors) &&
  Array.isArray(save.teams) &&
  Array.isArray(save.races) &&
  save.races.length === save.racesCompleted;

/** Brings a save from any older version up to date, or says what is wrong. */
export function upgradeSave(value: unknown): SaveGame | SaveProblem {
  if (typeof value !== "object" || value === null) return BROKEN_SAVE;
  const schema = (value as { schema?: unknown }).schema;
  if (typeof schema !== "number" || !Number.isInteger(schema) || schema < 1) {
    return BROKEN_SAVE;
  }
  if (schema > SAVE_SCHEMA) return NEWER_SAVE;
  try {
    const save = value as SaveGame;
    if (!looksRight(save)) return BROKEN_SAVE;
    if (schema === SAVE_SCHEMA) return save;
    return {
      ...STEPS.slice(schema - 1).reduce((now, step) => step(now), save),
      schema: SAVE_SCHEMA,
    };
  } catch {
    return BROKEN_SAVE;
  }
}
