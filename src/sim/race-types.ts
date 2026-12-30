import type { LapWeather } from "./weather.ts";
import type {
  CarRatings,
  Compound,
  DriverRatings,
  Pace,
  PlanStyle,
  RaceEntry,
  RacePlan,
  Rating,
  ResultRow,
  Stint,
  Track,
} from "./types.ts";

export type IncidentKind =
  | "crash"
  | "spin"
  | "damage"
  | "puncture"
  | "breakdown"
  | "car-trouble"
  | "safety-car"
  | "weather-change"
  | "slow-stop"
  | "teammates-fighting";

export type DecisionOption =
  | "pit"
  | "carry-on"
  | "retire"
  | "slow-down"
  | "push"
  | "hold"
  | "let-race"
  | "team-order";

export interface Incident {
  id: number;
  lap: number;
  kind: IncidentKind;
  driverIds: string[];
  cause: string;
  options: DecisionOption[];
  advice?: DecisionOption;
  decision?: DecisionOption;
  /** Seconds lost at once. Knock-on effects show up in the lap times. */
  timeLost: number;
}

export interface LapRow {
  driverId: string;
  lap: number;
  time: number;
  position: number;
  gapToLeader: number;
  gapAhead: number;
  compound: Compound;
  tireAge: number;
  tireWear: number;
  pace: Pace;
}

export interface PitStopRow {
  driverId: string;
  lap: number;
  from: Compound;
  to: Compound;
  /** Seconds stationary. */
  stopTime: number;
  /** Seconds lost in all, with the drive through the pit lane. */
  timeLost: number;
  error: boolean;
  placesLost: number;
}

export interface ConditionsRow extends LapWeather {
  lap: number;
  safetyCar: boolean;
}

export interface StrategyRow {
  driverId: string;
  style: PlanStyle;
  plannedStops: number[];
  actualStops: number[];
}

export interface RatingsRow {
  driverId: string;
  teamId: string;
  car: CarRatings;
  driver: DriverRatings;
  morale: Rating;
}

/** Everything the reports in HQ need, one array per table. */
export interface RaceReport {
  trackId: string;
  seed: number;
  results: ResultRow[];
  laps: LapRow[];
  pitStops: PitStopRow[];
  incidents: Incident[];
  conditions: ConditionsRow[];
  strategy: StrategyRow[];
  ratings: RatingsRow[];
}

/** Instructions from the pit wall for one lap, by driver id. */
export interface RaceCommands {
  pace?: Record<string, Pace>;
  /** Pit this lap. "auto" lets the strategist pick the tires. */
  pit?: Record<string, Compound | "auto">;
  /** Switch to a plan of this style, made for the rest of the race. */
  plan?: Record<string, PlanStyle>;
  /** The player's own plan from this lap on, starting with the tires in use. */
  stints?: Record<string, Stint[]>;
  /** Drivers whose stop is cheap, as a safety car comes out during their lap. */
  cheapStop?: string[];
  /** Drivers told to let their teammate past. */
  letPast?: string[];
  /**
   * Answers to incidents, by incident id. The advice is the default for pending
   * ones. An answer can also be given ahead, to one that happens on this lap.
   */
  decisions?: Record<number, DecisionOption>;
}

export interface RaceSetup {
  seed: number;
  track: Track;
  entries: RaceEntry[];
  /** The player's drivers. Their incidents wait for a decision. */
  playerDriverIds?: string[];
  /** Chosen plans by driver id. Everyone else picks their own. */
  plans?: Record<string, RacePlan>;
}

export interface RaceCar {
  entry: RaceEntry;
  /** Fixed number of this car, used to pick its random streams. */
  index: number;
  isPlayer: boolean;
  grid: number;
  position: number;
  totalTime: number;
  lapsCompleted: number;
  /** Seconds per lap from how the car suits the day. */
  form: number;
  compound: Compound;
  tireAge: number;
  tireWear: number;
  compoundsUsed: Compound[];
  plan: RacePlan;
  stint: number;
  /** The plan the car started the race on, for the reports. */
  firstPlan: RacePlan;
  pace: Pace;
  /** Seconds per lap lost to damage. */
  damage: number;
  puncture: boolean;
  /** Chance per lap that a wounded car gives up. */
  failureChance: number;
  pitRequest: Compound | "auto" | null;
  /** Seconds the next stop takes on top, to fix damage. */
  repairTime: number;
  /** Last lap on which the crew looked at changing tires for the weather. */
  weatherCheck: number;
  stops: number[];
  retired: string | null;
}

export interface RaceState {
  setup: RaceSetup;
  lap: number;
  /** Cars still running, in race order. */
  order: RaceCar[];
  cars: RaceCar[];
  weather: LapWeather[];
  safetyCarLaps: number;
  /** Player incidents to answer before the next lap. */
  pending: Incident[];
  lastTeammateFight: number;
  finished: boolean;
  laps: LapRow[];
  pitStops: PitStopRow[];
  incidents: Incident[];
  conditions: ConditionsRow[];
  /** Answers given ahead to incidents of the current lap. */
  answers: Record<number, DecisionOption>;
  /** The player's plans as the latest lap began, from the tires then in use. */
  planned: Record<string, Stint[]>;
  /** Where everyone was on the latest lap when a safety car came out on it. */
  caution: { time: number; shares: Record<string, number> } | null;
  /** New plans for the player's cars that the race forced on them. */
  replans: { driverId: string; lap: number; plan: RacePlan }[];
}
