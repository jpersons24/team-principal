"use client";

import { upgradeSave, type SaveProblem } from "../game/save-upgrades.ts";
import type { SaveGame } from "../sim/types.ts";
import { createLocalStore } from "./local-store.ts";

/**
 * The season as kept in this browser, from the first finished race on. The
 * first version of the game cannot read later saves, and would start over and
 * write on top of them. So it keeps its own copy, which is only read until there
 * is a newer one.
 */
const store = createLocalStore<SaveGame | SaveProblem>(
  "team-principal:save",
  upgradeSave,
  "team-principal:save:v1",
);

export const readSave = store.read;
export const writeSave = (save: SaveGame | null) => store.write(save);
export const useSave = store.useValue;
