/** Every rating, skill and morale score runs from 0 to 100. */
export type Rating = number;

export interface DriverRatings {
  pace: Rating;
  consistency: Rating;
  tireManagement: Rating;
  wetWeather: Rating;
  feedback: Rating;
}

export interface Driver {
  id: string;
  name: string;
  /** Three-letter code shown on the timing screen. */
  code: string;
  birthYear: number;
  ratings: DriverRatings;
  /** Highest overall rating the driver can reach. The player only sees an estimate. */
  potential: Rating;
}

export interface CarRatings {
  aero: Rating;
  engine: Rating;
  reliability: Rating;
}

export type EngineSupplier =
  "Mercedes" | "Ferrari" | "Red Bull Ford" | "Honda" | "Audi";

/** Skill of the people who affect race day. */
export interface RaceStaff {
  strategist: Rating;
  raceEngineers: [Rating, Rating];
  pitCrew: Rating;
}

export interface Team {
  id: string;
  name: string;
  engineSupplier: EngineSupplier;
  car: CarRatings;
  staff: RaceStaff;
  driverIds: [string, string];
}

export interface Track {
  id: string;
  grandPrix: string;
  circuit: string;
  /** ISO date of the race. */
  date: string;
  lengthKm: number;
  laps: number;
  /** Typical race lap in seconds for a perfect car on fresh soft tires. */
  baseLap: number;
  /** Seconds lost driving through the pits, before the stop itself. */
  pitLoss: number;
  /** Share of car pace that comes from aero; the rest is engine. */
  aeroWeight: number;
  /** 0 is almost impossible to pass, 1 is easy. */
  overtaking: number;
  /** 1 is average. */
  tireWear: number;
  rainChance: number;
  /** Chance that a car stopped on track brings out the safety car. */
  safetyCarChance: number;
}

export type DryCompound = "soft" | "medium" | "hard";
export type Compound = DryCompound | "intermediate" | "wet";
export type Pace = "push" | "hold" | "save";
export type PlanStyle = "safe" | "balanced" | "aggressive";

export interface Stint {
  compound: Compound;
  /** Last lap of the stint. On wet tires this is a forecast. */
  endLap: number;
}

export interface RacePlan {
  style: PlanStyle;
  stints: Stint[];
  /** Edited by the player, so it is kept to for as long as it makes sense. */
  custom?: true;
}

/** One car on the grid, with everything that affects its race. */
export interface RaceEntry {
  driver: Driver;
  teamId: string;
  car: CarRatings;
  strategist: Rating;
  raceEngineer: Rating;
  pitCrew: Rating;
  morale: Rating;
}

// Sponsors

export type SponsorSlot = "primary" | "secondary";

/** For example: two finishes in the top 15. Position 24 means any finish. */
export interface SponsorTarget {
  position: number;
  times: number;
}

export interface SponsorContract {
  sponsor: string;
  slot: SponsorSlot;
  signingFee: number;
  payPerRace: number;
  bonus: { target: SponsorTarget; amount: number };
  renewalCondition: SponsorTarget;
  lengthInRaces: number;
  racesLeft: number;
}

// People under contract

export interface TechnicalDirector {
  name: string;
  skill: Rating;
  /** For a season. */
  salary: number;
  temperament: string;
}

export interface DriverContract {
  /** For a season. Negative when the driver's backers pay the team. */
  salary: number;
  seasonsLeft: number;
  /** Paid to the driver for each points finish. */
  pointsBonus: number;
  status: "equal" | "number-one";
}

// Saves

export interface SaveGame {
  /** Shape of the save, so old saves can be upgraded. */
  schema: 1;
  /** Goes up with every save, so an old tab cannot overwrite newer progress. */
  version: number;
  seed: number;
  season: number;
  /** Races already completed this season. */
  racesCompleted: number;
  balance: number;
  reputation: Rating;
  playerTeamId: string;
  teams: Team[];
  drivers: Driver[];
  technicalDirector: TechnicalDirector;
  /** The player's drivers, by driver id. */
  driverContracts: Record<string, DriverContract>;
  morale: {
    drivers: Record<string, Rating>;
    development: Rating;
    raceTeam: Rating;
    pitCrew: Rating;
    office: Rating;
  };
  sponsors: SponsorContract[];
}
