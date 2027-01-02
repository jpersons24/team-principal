import type { FacilityId } from "../sim/types.ts";

// What each facility can become. Invented for balance, like all prices.
// The tests play whole seasons to see whether upgrades are still worth it.

const MILLION = 1_000_000;

/** Research points for each car after a race. */
export const RESEARCH = {
  /** For covering the whole distance. Less if the car stops early. */
  distance: 10,
  /** For each place better than the car should manage, up to the most. */
  perPlace: 2,
  mostForPlaces: 10,
};

/** The share a technical director with a skill of 100 adds to the points. */
export const DIRECTOR_RESEARCH = 0.5;
/** What a new team begins with. Too little for anything until the first race. */
export const STARTING_RESEARCH = 8;

/** Upgrades that can be under way at once, each in another facility. */
export const MOST_BUILDS = 2;

export const HIGHEST_LEVEL = 4;

/** To start building levels 1 to 4. The same at every facility. */
export const RESEARCH_COST = [60, 120, 220, 360];
/** Races it takes to build levels 1 to 4. */
export const BUILD_RACES = [2, 4, 6, 8];

export interface FacilityLevel {
  name: string;
  /** What it replaces or adds, in a sentence. */
  text: string;
}

export interface Facility {
  id: FacilityId;
  name: string;
  /** What the team begins with, then levels 1 to 4. */
  levels: [
    FacilityLevel,
    FacilityLevel,
    FacilityLevel,
    FacilityLevel,
    FacilityLevel,
  ];
  /** To build levels 1 to 4. */
  cost: [number, number, number, number];
  /** Added to the bill of every race by each level. */
  upkeep: number;
}

export const FACILITIES: Record<FacilityId, Facility> = {
  development: {
    id: "development",
    name: "Workshop",
    levels: [
      {
        name: "Small workshop",
        text: "Enough to run the car, not to improve it.",
      },
      { name: "Better machinery", text: "New parts, made in-house." },
      { name: "Design office", text: "Engineers with time to think ahead." },
      { name: "Wind tunnel", text: "Test every shape before it is built." },
      { name: "Research lab", text: "The best tools in the sport." },
    ],
    cost: [1.5 * MILLION, 3 * MILLION, 5.5 * MILLION, 9 * MILLION],
    upkeep: 0.05 * MILLION,
  },
  simulator: {
    id: "simulator",
    name: "Driver simulator",
    levels: [
      { name: "Desktop simulator", text: "A screen, a wheel and a chair." },
      { name: "Full cockpit", text: "Drivers practice in a real seat." },
      { name: "Motion platform", text: "They feel every bump and slide." },
      { name: "Real track models", text: "Setups are ready before Friday." },
      { name: "Car-matched simulator", text: "It drives just like your car." },
    ],
    cost: [0.8 * MILLION, 1.6 * MILLION, 3 * MILLION, 5 * MILLION],
    upkeep: 0.03 * MILLION,
  },
  practice: {
    id: "practice",
    name: "Pit crew practice center",
    levels: [
      {
        name: "Marked-out pit box",
        text: "Practice happens in a corner of the car park.",
      },
      { name: "Practice car", text: "A real car to change tires on." },
      { name: "Gym and trainers", text: "A fitter crew makes fewer errors." },
      { name: "Video analysis", text: "Every stop, frame by frame." },
      { name: "Pit lane replica", text: "Practice under race pressure." },
    ],
    cost: [0.4 * MILLION, 0.8 * MILLION, 1.5 * MILLION, 2.5 * MILLION],
    upkeep: 0.02 * MILLION,
  },
};

export const FACILITY_LIST = Object.values(FACILITIES);

/**
 * Aero the car gains after every race, by level. Rivals gain about 0.17. Less
 * for a car that is good already. Car parts bring most of the gains.
 */
export const AERO_PER_RACE = [0, 0.2, 0.3, 0.4, 0.5];

/** Points each simulator level adds to both drivers and both engineers. */
export const SIMULATOR_BONUS = { consistency: 4, raceEngineer: 5 };

/** What the simulator does on top of that, from the level that brings it. */
export const SIMULATOR = {
  /** Added to how fast drivers learn from good races. */
  learning: { level: 1, by: 0.05 },
  motion: { level: 2, consistency: 4 },
  setups: { level: 3, raceEngineer: 10 },
  /** New parts are tried out first, so fewer of them fail. */
  parts: { level: 4, risk: 0.7 },
};

/** Points each practice center level adds to the pit crew's skill. */
export const PRACTICE_BONUS = 6;

/** What the practice center does on top of that. */
export const PRACTICE = {
  quicker: { level: 1, seconds: 0.15 },
  cleaner: { level: 2, errors: 0.7 },
  /** How fast the crew gains skill from races. */
  learning: { level: 3, speed: 2 },
  /** From here on, a bad mood no longer shows in the stops. */
  pressure: { level: 4 },
};
