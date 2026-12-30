"use client";

import type { Opening } from "../game/opening.ts";
import { createLocalStore } from "./local-store.ts";

/** The opening choices as kept in this browser. */
export interface StoredOpening {
  opening: Opening;
  /** True once the player has signed everyone and started the season. */
  started: boolean;
}

const isTextOrNull = (value: unknown) =>
  value === null || typeof value === "string";

const store = createLocalStore<StoredOpening>(
  "team-principal:opening:v1",
  ({ opening, started }) =>
    typeof started === "boolean" &&
    Number.isInteger(opening.seed) &&
    typeof opening.teamName === "string" &&
    [opening.sponsor, opening.engine, opening.director].every(isTextOrNull) &&
    Array.isArray(opening.drivers) &&
    opening.drivers.length === 2 &&
    opening.drivers.every(isTextOrNull) &&
    [null, 0, 1].includes(opening.numberOne),
);

export const saveOpening = store.write;
export const useOpening = store.useValue;
