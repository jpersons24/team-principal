import type { StaffRole } from "../sim/types.ts";

// How often things happen between races. What can happen is written in
// src/game/event-list.ts, next to the rules for when it fits.

/** The chance that something happens after a race. */
export const EVENT_CHANCE = 0.5;
/** Races before the same event can come back. */
export const EVENT_REST = 12;
/** Messages that are kept to look back on. */
export const INBOX_SIZE = 12;

/** The skill of someone who stands in for a person who left. */
export const STAND_IN = { skill: 52 };
export const STAND_IN_NAMES: Record<StaffRole, string> = {
  strategist: "Pim from accounting",
  "engineer-1": "Gus from the garage",
  "engineer-2": "Dot from the garage",
  "pit-crew": "The local tire shop",
};
