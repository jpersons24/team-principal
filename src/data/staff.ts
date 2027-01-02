import type { StaffMember, StaffRole, StaffTrait } from "../sim/types.ts";

// The people behind race day: what they earn, how they get better, and who is
// looking for a job. All invented, and priced for balance.

const MILLION = 1_000_000;

export const STAFF_ROLES: Record<
  StaffRole,
  {
    name: string;
    /** What a better one brings. */
    brings: string;
    /** What someone with a skill of 60 earns for each race. */
    wage: number;
  }
> = {
  strategist: {
    name: "Strategist",
    brings: "Better race plans, and better calls in the rain.",
    wage: 0.07 * MILLION,
  },
  "engineer-1": {
    name: "Race engineer 1",
    brings: "More pace for the first car, and a driver who trusts them.",
    wage: 0.06 * MILLION,
  },
  "engineer-2": {
    name: "Race engineer 2",
    brings: "More pace for the second car, and a driver who trusts them.",
    wage: 0.06 * MILLION,
  },
  "pit-crew": {
    name: "Pit crew",
    brings: "Quicker stops with fewer mistakes.",
    wage: 0.11 * MILLION,
  },
};

export const ROLE_LIST = Object.keys(STAFF_ROLES) as StaffRole[];

/** Wages go up with skill to this power: 84 costs a bit over twice as much as 60. */
export const WAGE_GROWTH = 2.3;

/** Who a new team begins with. Together they earn $0.3M a race. */
export const STARTING_STAFF: Record<
  StaffRole,
  Omit<StaffMember, "experience">
> = {
  strategist: { name: "Dag Ellingsen", wage: 0.07 * MILLION, trait: "none" },
  "engineer-1": {
    name: "Rosa Quintero",
    wage: 0.065 * MILLION,
    trait: "none",
  },
  "engineer-2": {
    name: "Callum Pryce",
    wage: 0.06 * MILLION,
    trait: "none",
  },
  "pit-crew": {
    name: "Big Stan’s crew",
    wage: 0.105 * MILLION,
    trait: "none",
  },
};

/** What makes a person different from others with the same skill. */
export const TRAITS: Record<StaffTrait, { label: string; text: string }> = {
  none: { label: "Professional", text: "Does the job. No surprises." },
  learner: { label: "Quick learner", text: "Gets better twice as fast." },
  loyal: {
    label: "Loyal",
    text: "Never leaves for a rival, or asks for more in the winter.",
  },
  warm: {
    label: "People person",
    text: "Gets close to a driver twice as fast.",
  },
  steady: {
    label: "Cool head",
    text: "Takes the edge off a bad race for everyone around them.",
  },
};

/** How much faster a quick learner learns, and a people person bonds. */
export const TRAIT_SPEED = 2;
/** What a cool head gives back of a bad race. */
export const COOL_HEAD = 2;

/** The skill of the five candidates for a job, give or take the spread. */
export const CANDIDATES = { skills: [50, 59, 67, 75, 84], spread: 4 };
/** New people are looking for a job after this many races. */
export const MARKET_RACES = 4;
/** Paid once to sign someone, in races of their wage. */
export const SIGNING_RACES = 4;
/** What it does to the mood when a colleague has to go. */
export const LET_GO_MORALE = -3;

/** Skill gained in a race, less so the better they are. */
export const STAFF_EXPERIENCE = 0.07;
export const MOST_SKILL = 95;

/** What an engineer and a driver gain from knowing each other. */
export const BOND = {
  /** For each race together, out of 100. */
  perRace: 4,
  /** Engineer skill at a bond of 100. */
  most: 6,
};

/** An extra practice program for the pit crew. */
export const CREW_TRAINING = {
  money: 0.3 * MILLION,
  races: 2,
  skill: 2,
  /** Added to their mood after every race of it. */
  mood: -3,
};

export const STAFF_NAMES = [
  "Anouk Vermeer",
  "Bastien Corbeau",
  "Chidi Okonjo",
  "Delphine Marchetti",
  "Emil Sandstrøm",
  "Farida Haddad",
  "Gwen Abernathy",
  "Hugo Santacruz",
  "Ines Karlović",
  "Jonah Whitlock",
  "Keiko Morinaga",
  "Lucía Belmonte",
  "Magnus Thorsen",
  "Nadia Oyelaran",
  "Otto Brandmeier",
  "Petra Novotná",
  "Quentin Duforest",
  "Ravi Chandrasekar",
  "Saoirse Gallagher",
  "Tobias Ekholm",
  "Uma Ferreira",
  "Viktor Aslanov",
  "Wanda Kowalczyk",
  "Yara Benhamou",
];

/** Crews are known by who leads them. */
export const CREW_NAMES = [
  "Mad Dog Mulligan’s crew",
  "Auntie Bea’s crew",
  "The Kranz brothers’ crew",
  "Little Olga’s crew",
  "Coach Delacroix’s crew",
  "Sparky Nakagawa’s crew",
  "The Fontaine sisters’ crew",
  "Sergeant Pike’s crew",
  "Nonno Renzo’s crew",
  "Lucky Lindholm’s crew",
];

/** Replacing a driver during the season. */
export const SWAP = {
  offers: 5,
  /** Not worth it with fewer races than this to go. */
  races: 2,
  /** What seeing a teammate go does to the mood of the other driver. */
  teammate: -4,
};
