"use client";

import { addFacilities } from "../game/facilities.ts";
import type { SaveGame } from "../sim/types.ts";
import { createLocalStore } from "./local-store.ts";

/** The season as kept in this browser, from the first finished race on. */
const store = createLocalStore<SaveGame>(
  "team-principal:save:v1",
  (save) =>
    save.schema === 1 &&
    Number.isInteger(save.seed) &&
    Number.isFinite(save.balance) &&
    Array.isArray(save.sponsors) &&
    Array.isArray(save.teams) &&
    Array.isArray(save.races) &&
    save.races.length === save.racesCompleted,
  addFacilities,
);

export const readSave = store.read;
export const writeSave = store.write;
export const useSave = store.useValue;
