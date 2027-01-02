import type { CarPart, CarRatings } from "../sim/types.ts";

// Parts the team can develop. Invented for balance, like all prices. The
// tests play several seasons to see whether parts are worth it, and whether
// they stop a rich team from running away.

const MILLION = 1_000_000;

export interface PartInfo {
  id: CarPart;
  name: string;
  text: string;
  raises: keyof CarRatings;
  /** Rating points for a basic car. Less for one that is good already. */
  gain: number;
  cost: number;
  research: number;
  races: number;
  /** The chance that it does not work. */
  risk: number;
}

export const CAR_PARTS: PartInfo[] = [
  {
    id: "front-wing",
    name: "Front wing",
    text: "A quick job that seldom goes wrong.",
    raises: "aero",
    gain: 1.5,
    cost: 0.7 * MILLION,
    research: 10,
    races: 1,
    risk: 0.15,
  },
  {
    id: "rear-wing",
    name: "Rear wing",
    text: "More grip for the rear tires.",
    raises: "aero",
    gain: 1.8,
    cost: 0.85 * MILLION,
    research: 12,
    races: 2,
    risk: 0.15,
  },
  {
    id: "sidepods",
    name: "Sidepods",
    text: "Cleaner air along the whole car.",
    raises: "aero",
    gain: 2.8,
    cost: 1.4 * MILLION,
    research: 20,
    races: 3,
    risk: 0.25,
  },
  {
    id: "floor",
    name: "Floor",
    text: "The biggest gain of all, and the hardest to get right.",
    raises: "aero",
    gain: 4.5,
    cost: 2.1 * MILLION,
    research: 30,
    races: 4,
    risk: 0.35,
  },
  {
    id: "engine",
    name: "Engine update",
    text: "Your supplier does most of the work. Lost if you change supplier.",
    raises: "engine",
    gain: 2.5,
    cost: 1.75 * MILLION,
    research: 25,
    races: 3,
    risk: 0.1,
  },
  {
    id: "cooling",
    name: "Cooling",
    text: "Fewer breakdowns, most of all in the heat.",
    raises: "reliability",
    gain: 3,
    cost: 1.05 * MILLION,
    research: 15,
    races: 2,
    risk: 0.15,
  },
  {
    id: "gearbox",
    name: "Gearbox",
    text: "The part that fails most often, built again from scratch.",
    raises: "reliability",
    gain: 5,
    cost: 1.4 * MILLION,
    research: 20,
    races: 3,
    risk: 0.2,
  },
];

/** A car below this gets the whole gain at the normal price. */
export const BASIC_CAR: Record<keyof CarRatings, number> = {
  aero: 62,
  engine: 85,
  reliability: 73,
};
/** How much dearer a part gets for each rating point above a basic car. */
export const DEARER = { aero: 0.025, engine: 0.04, reliability: 0.025 };

/** Making the same part again in a season. */
export const AGAIN = { cost: 0.3, gain: 0.85 };
/** What a failed attempt teaches for the next one. */
export const AFTER_FAILURE = { cost: -0.2, risk: -0.08 };
export const RISK_LIMITS: [number, number] = [0.03, 0.6];

/** What the technical director brings, by skill. */
export const DIRECTOR_PARTS = {
  /** Added to the gain for each point of skill above 50. */
  gain: 0.006,
  /** Taken off the risk for each point of skill above 50. */
  risk: 0.004,
};

/** How the mood in the workshop changes the risk. */
export const MOOD_RISK = { happy: -0.03, unhappy: 0.05 };

/** Working day and night on a part, to have it sooner. */
export const RUSH = {
  /** The share of the races it still takes, rounded up. */
  races: 0.5,
  cost: 1.5,
  /** Added to the risk. */
  risk: 0.15,
};

/** What each level of the workshop adds, from the level it opens at. */
export const WORKSHOP = {
  faster: { level: 1, races: 1, from: 3 },
  projects: { level: 2, most: 2 },
  better: { level: 3, gain: 1.2 },
  safer: { level: 4, risk: 0.5 },
};

/** Skill a technical director gains, less so the better they are. */
export const EXPERIENCE = { race: 0.04, success: 0.4, failure: 0.25 };
