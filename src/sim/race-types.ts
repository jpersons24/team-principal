import type { DamagedPart, Repair, Wound } from "./repairs.ts";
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
  | "teammates-fighting"
  | "strategy";

export type DecisionOption =
  | "pit"
  | "carry-on"
  | "retire"
  | "slow-down"
  | "push"
  | "hold"
  | "let-race"
  | "team-order"
  | "new-plan"
  | "keep-plan";

/** A change to a planned strategy that the strategist asks the player about. */
export interface Proposal {
  reason:
    /** Another lap avoids the cars the driver would come out behind. */
    | "traffic"
    /** The tires are worn out before the planned stop. */
    | "worn-tires"
    /** Every dry race needs two kinds of tires, and this is the last chance. */
    | "second-tires"
    /** The track is too wet for the slicks of a stop that is due. */
    | "still-wet"
    /** Rain makes the tires of a stop that is due the wrong ones. */
    | "wrong-tires";
  /** The rest of the race if the player agrees, from the tires in use. */
  plan: RacePlan;
}

export interface Incident {
  id: number;
  lap: number;
  kind: IncidentKind;
  driverIds: string[];
  cause: string;
  options: DecisionOption[];
  advice?: DecisionOption;
  decision?: DecisionOption;
  /** The tires a stop for the weather is for. */
  tires?: PitCall;
  /** What was hit, for damage and car trouble. */
  part?: DamagedPart;
  /** What the strategist wants to do, for a change of strategy. */
  proposal?: Proposal;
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
  repairs: Repair[];
}

export interface ConditionsRow extends LapWeather {
  lap: number;
  safetyCar: boolean;
  /** Cars raced on slicks and on rain tires, so lap times show which is best. */
  mixed: boolean;
}

/** Why the safety car came out at the end of a lap. */
export interface SafetyCarCall {
  lap: number;
  reason: "crash" | "breakdown" | "debris";
  /** The driver behind it, if anyone. */
  driverId: string | null;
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
  raceEngineer: Rating;
  morale: Rating;
}

/** One attempt to pass on the track, without pit stops or a troubled car. */
export interface DuelRow {
  lap: number;
  attackerId: string;
  defenderId: string;
  passed: boolean;
  /** How likely the pass was, with the skill of both drivers counted. */
  chance: number;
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
  safetyCars: SafetyCarCall[];
  strategy: StrategyRow[];
  ratings: RatingsRow[];
  duels: DuelRow[];
}

/**
 * The tires for a stop. "auto" lets the strategist pick any, and "slicks" the
 * best of those for a dry track.
 */
export type PitCall = Compound | "auto" | "slicks";

/** Instructions from the pit wall for one lap, by driver id. */
export interface RaceCommands {
  pace?: Record<string, Pace>;
  /** Pit this lap. */
  pit?: Record<string, PitCall>;
  /** Switch to a plan of this style, made for the rest of the race. */
  plan?: Record<string, PlanStyle>;
  /** The player's own plan from this lap on, starting with the tires in use. */
  stints?: Record<string, Stint[]>;
  /** Drivers whose stop is cheap, as a safety car comes out during their lap. */
  cheapStop?: string[];
  /**
   * Tells a driver to let their teammate past, or takes that back. It stands
   * until the teammate is through.
   */
  letPast?: Record<string, boolean>;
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
  wounds: Wound[];
  /** Seconds per lap lost to all of them. */
  damage: number;
  puncture: boolean;
  /** Chance per lap that a wounded car gives up. */
  failureChance: number;
  pitRequest: PitCall | null;
  /** The next stop is for repairs, whether they win back their time or not. */
  repairAsked: boolean;
  /** Last lap on which the crew looked at changing tires for the weather. */
  weatherCheck: number;
  /** Stops made when the player was last asked, so nobody asks every lap. */
  asked: Partial<Record<Proposal["reason"], number>>;
  /** The player said no to the stop for a second kind of tires. */
  refusedSecondTires: boolean;
  stops: number[];
  /** Told to give up the place to their teammate, once close enough. */
  lettingPast: boolean;
  /** Does not try to win the place back from their teammate up to this lap. */
  staysBehindUntil: number;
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
  safetyCars: SafetyCarCall[];
  duels: DuelRow[];
  /** Places given up to a teammate on the pit wall's orders. */
  swaps: { lap: number; driverId: string; teammateId: string }[];
  /** Stops of the player's cars that the strategist moved to avoid traffic. */
  movedStops: { driverId: string; lap: number; from: number; to: number }[];
  /** Answers given ahead to incidents of the current lap. */
  answers: Record<number, DecisionOption>;
  /** The player's plans as the latest lap began, from the tires then in use. */
  planned: Record<string, Stint[]>;
  /** Where everyone was on the latest lap when a safety car came out on it. */
  caution: { time: number; shares: Record<string, number> } | null;
  /** New plans for the player's cars that the race forced on them. */
  replans: { driverId: string; lap: number; plan: RacePlan }[];
}
