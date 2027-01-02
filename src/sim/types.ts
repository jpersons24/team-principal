import type { RaceCommands } from "./race-types.ts";

/** Every rating, skill and morale score runs from 0 to 100. */
export type Rating = number;

export interface DriverRatings {
  pace: Rating;
  consistency: Rating;
  tireManagement: Rating;
  wetWeather: Rating;
  /** Passing, defending and staying out of trouble with other cars. */
  racecraft: Rating;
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
  /**
   * How easily trouble brings out the safety car, from 0 to 1. Walls close to
   * the track turn more mistakes into crashes, which always do.
   */
  safetyCarChance: number;
}

export type DryCompound = "soft" | "medium" | "hard";
export type Compound = DryCompound | "intermediate" | "wet";
/** "defend" gives up a little speed to keep the car behind from passing. */
export type Pace = "push" | "hold" | "save" | "defend";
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
  /** What a practice center does for the stops. Missing if it does nothing. */
  practiced?: {
    /** Seconds off every stop. */
    faster: number;
    /** What is left of the chance of a slow stop, from 0 to 1. */
    errors: number;
  };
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
  /** Finishes that count towards the renewal condition so far. */
  targetHits: number;
  /** A signed deal that starts when this one ends. */
  next?: SponsorContract;
}

// People under contract

export interface TechnicalDirector {
  name: string;
  skill: Rating;
  /** For a season. */
  salary: number;
  temperament: string;
  /** From 0 to 1, on the way to the next point of skill. */
  experience?: number;
}

/** The jobs on race day. Each engineer works with the driver in their seat. */
export type StaffRole = "strategist" | "engineer-1" | "engineer-2" | "pit-crew";

export type StaffTrait = "none" | "learner" | "loyal" | "warm" | "steady";

/** Someone with a job on race day. Their skill is in `Team.staff`. */
export interface StaffMember {
  name: string;
  /** For each race. */
  wage: number;
  trait: StaffTrait;
  /** From 0 to 1, on the way to the next point of skill. */
  experience: number;
}

/** How well a race engineer knows a driver. */
export interface Bond {
  driverId: string;
  value: Rating;
}

export interface DriverContract {
  /** For a season. Negative when the driver's backers pay the team. */
  salary: number;
  seasonsLeft: number;
  /** Paid to the driver for each points finish. */
  pointsBonus: number;
  status: "equal" | "number-one";
}

// Running out of money

/** The string attached to an investor's money, until it is paid back. */
export type RescueTerms =
  | { kind: "share"; /** Of the prize money, from 0 to 1. */ share: number }
  | { kind: "target"; target: SponsorTarget }
  | { kind: "driver"; driverId: string; /** Who has to go. */ instead: string };

export interface Rescue {
  investor: string;
  terms: RescueTerms;
  /** Finishes that count towards a target so far. */
  hits: number;
  /** What is left after the last race comes out of the payout. */
  owed: number;
  /** The target was missed, which made it more. */
  missed?: true;
}

// Events between races

/** What a choice does. Everything in here happens at once. */
export interface EventEffects {
  money?: number;
  reputation?: number;
  research?: number;
  /** Moods that move, by group. */
  mood?: Partial<Record<Exclude<MoraleGroup, "driver">, number>>;
  /** The moods of single drivers, by id. */
  drivers?: Record<string, number>;
  /** What happens to one of the people. */
  staff?: {
    role: StaffRole;
    skill?: number;
    /** What is left of or added to the wage, 1 being no change. */
    wage?: number;
    /** They leave, and someone with a lower skill stands in. */
    leaves?: true;
  };
  /** Races that the parts under way take longer. */
  delay?: number;
}

export interface EventChoice {
  label: string;
  effects: EventEffects;
  /** What came of it, told afterwards. */
  result: string;
  /** With a chance from 0 to 1, this happens instead. */
  risk?: { chance: number; effects: EventEffects; result: string };
}

/** Something that happened between two races, waiting for an answer or not. */
export interface InboxMessage {
  /** Which event it is, so that it does not come back too soon. */
  event: string;
  season: number;
  /** Races completed when it came in. */
  round: number;
  from: string;
  title: string;
  text: string;
  /** The last one is what happens if the player does not answer. */
  choices: EventChoice[];
  /** What was done about it, and what came of that. */
  answer?: { choice: number; effects: EventEffects; result: string };
  /** The race came first, so the last choice was made for the player. */
  ignored?: true;
}

// Season

export interface MoneyLine {
  label: string;
  /** In dollars. Negative for costs. */
  amount: number;
}

export interface ResultRow {
  position: number;
  driverId: string;
  teamId: string;
  grid: number;
  lapsCompleted: number;
  totalTime: number;
  /** Seconds behind the winner. */
  gap: number;
  lapsDown: number;
  fastestLap: number | null;
  stops: number;
  points: number;
  /** Why the car stopped, or null if it finished. */
  retired: string | null;
}

/** The buildings that can be upgraded. */
export type FacilityId = "development" | "simulator" | "practice";

export interface FacilityBuild {
  facility: FacilityId;
  /** Races until the next level opens. */
  racesLeft: number;
}

/** Research points from a race, and where they came from. */
export interface RaceResearch {
  /** The place the car should have managed. */
  expected: number;
  distance: number;
  places: number;
  director: number;
}

/** The driver ratings that go up and down with results. */
export type LearnedRating = Exclude<keyof DriverRatings, "feedback">;

/** The driver ratings that can be trained. */
export type TrainedRating = Exclude<LearnedRating, "consistency">;

export interface DriverTraining {
  driverId: string;
  rating: TrainedRating;
  /** Races until it is done. */
  racesLeft: number;
}

/** How one of the player's drivers is getting on this season. */
export interface DriverForm {
  /** From -1 to 1. A rating changes by a point when it gets to either end. */
  progress: Record<LearnedRating, number>;
  /** Points each rating has gained or lost this season. */
  change: Record<LearnedRating, number>;
}

/** A driver rating that changed after a race, and why. */
export interface RatingChange {
  driverId: string;
  rating: LearnedRating;
  by: number;
  reason: string;
}

/** Skill that changed after a race. */
export interface StaffChange {
  role: StaffRole;
  by: number;
}

/** Everyone with a mood of their own. */
export type MoraleGroup =
  "driver" | "raceTeam" | "pitCrew" | "development" | "office";

export interface MoraleReason {
  by: number;
  reason: string;
}

/** What a race did to the mood of a driver or a group, and why. */
export interface MoraleChange {
  group: MoraleGroup;
  /** Only for a driver. */
  driverId?: string;
  /** All reasons together, unless the score was at an end already. */
  by: number;
  reasons: MoraleReason[];
}

export type CarPart =
  | "front-wing"
  | "rear-wing"
  | "sidepods"
  | "floor"
  | "engine"
  | "cooling"
  | "gearbox";

/** A part under way, with the gain and risk from when it was started. */
export interface PartBuild {
  part: CarPart;
  races: number;
  racesLeft: number;
  gain: number;
  risk: number;
  /** Done in less time, at a price. Missing for a part that was not. */
  rushed?: true;
}

/** How a part went this season. */
export interface PartRecord {
  made: number;
  /** Failed attempts since it last worked. */
  failures: number;
}

/** A part that was finished. A gain of 0 means that it failed. */
export interface PartResult {
  part: CarPart;
  gain: number;
}

/** A car on the grid as it was at the start of a race. */
export interface RecordedEntry extends Omit<RaceEntry, "driver"> {
  driverId: string;
  ratings: DriverRatings;
}

/** All that went into a race, so that it can be run again. */
export interface RaceRecord {
  /** The rules it was raced by, as they change the outcome. */
  rules: number;
  seed: number;
  entries: RecordedEntry[];
  playerDriverIds: string[];
  /** The plans the player picked, by driver id. */
  plans: Record<string, RacePlan>;
  /** The player's orders, for the laps that had any. */
  orders: ({ lap: number } & RaceCommands)[];
}

/** What is kept of a race once it is over. */
export interface CompletedRace {
  trackId: string;
  results: ResultRow[];
  money: MoneyLine[];
  /** The balance once all of it was paid. */
  balance: number;
  research: RaceResearch;
  /** News from the sponsors, such as a contract that ended. */
  sponsorNews: string[];
  /** Upgrades that were finished after the race. */
  facilityNews: string[];
  /** Ratings of the player's drivers that changed after the race. */
  ratingChanges: RatingChange[];
  /** Car parts that were finished. Missing in races from older saves. */
  partResults?: PartResult[];
  /** People who got better. Missing in races from older saves. */
  staffChanges?: StaffChange[];
  /** Moods that moved. Missing in races from older saves. */
  moraleChanges?: MoraleChange[];
  /** What it takes to run the race again. Missing in races from older saves. */
  record?: RaceRecord;
}

/** One finished season, in short. */
export interface SeasonSummary {
  season: number;
  place: number;
  points: number;
  wins: number;
}

/** Who the player picks before a season. Each refers to an offer. */
export interface Choices {
  sponsor: string | null;
  engine: EngineSupplier | null;
  director: string | null;
  drivers: [string | null, string | null];
  /** The seat promised number one status, if any. */
  numberOne: 0 | 1 | null;
}

// Saves

export interface SaveGame {
  /** Shape of the save, so old saves can be upgraded. */
  schema: 4;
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
  people: Record<StaffRole, StaffMember>;
  /** Between each engineer and their driver. Counts only for that driver. */
  bonds: [Bond | null, Bond | null];
  /** Races left of the pit crew's extra practice, or 0. */
  crewTraining: number;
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
  /** The player's drivers, by driver id. */
  driverForm: Record<string, DriverForm>;
  /** Programs under way, at most one for each driver. */
  training: DriverTraining[];
  /** How often each driver has started a program, by driver id. */
  trained: Record<string, Partial<Record<TrainedRating, number>>>;
  /** Points to spend on upgrades. */
  research: number;
  /** Levels from 0 to 4. They stay with the team from season to season. */
  facilities: Record<FacilityId, number>;
  /** Upgrades under way. */
  builds: FacilityBuild[];
  /** Car parts under way. */
  partBuilds: PartBuild[];
  /** How each part went this season. */
  parts: Record<CarPart, PartRecord>;
  /** Newest first. Only the first can still wait for an answer. */
  inbox: InboxMessage[];
  /** The investor who keeps the team going until they are paid back. */
  rescue?: Rescue;
  /** This season so far, first race first. */
  races: CompletedRace[];
  /** Seasons before this one, first season first. */
  history: SeasonSummary[];
  /** The choices for next season, while the player is making them. */
  winter?: Choices;
  /** The team could not pay for another season, and is over for good. */
  ended?: true;
}
