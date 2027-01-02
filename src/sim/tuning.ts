/**
 * Balance numbers of the simulation that the lab can change. The game itself
 * always runs on GAME_TUNING: to change the game, change it here.
 */
export interface Tuning {
  /** Seconds a lap, on a 90 second lap, for each point of car rating. */
  carPace: number;
  /** The same for each point of a driver's pace. */
  driverPace: number;
  /** Lap-to-lap variation, where 1 is the game's. */
  lapNoise: number;
  /** Seconds a lap that a car gains or loses on the day. */
  dayForm: number;

  /** Distance until each tire is worn out, in km. */
  softLife: number;
  mediumLife: number;
  hardLife: number;
  /** Seconds a lap slower than a fresh soft tire. */
  mediumOffset: number;
  hardOffset: number;
  /** Time lost to tire wear, where 1 is the game's. */
  wearCost: number;

  /** Seconds a lap gained by pushing and lost by saving. */
  pushGain: number;
  saveCost: number;
  /** Tire wear when pushing and saving, where 1 is a normal lap. */
  pushWear: number;
  saveWear: number;

  /** Share of the usual pit lane time under the safety car. */
  cheapStop: number;
  /** Chance of a slow stop, a breakdown, and so on, where 1 is the game's. */
  slowStops: number;
  breakdowns: number;
  mistakes: number;
  punctures: number;
  contact: number;
  /** Share of mistakes that end in a crash, where the track is all walls. */
  crashShare: number;

  /** Rating points rivals gain per race on average, and how much it varies. */
  rivalGain: number;
  rivalSpread: number;
}

export const GAME_TUNING: Readonly<Tuning> = {
  carPace: 0.045,
  driverPace: 0.022,
  lapNoise: 1,
  dayForm: 0.22,
  softLife: 105,
  mediumLife: 165,
  hardLife: 240,
  mediumOffset: 0.45,
  hardOffset: 0.8,
  wearCost: 1,
  pushGain: 0.3,
  saveCost: 0.5,
  pushWear: 1.3,
  saveWear: 0.72,
  cheapStop: 0.5,
  slowStops: 1,
  breakdowns: 1,
  mistakes: 1,
  punctures: 1,
  contact: 1,
  crashShare: 0.35,
  rivalGain: 0.12,
  rivalSpread: 0.25,
};

/** What the simulation reads. Only withTuning changes it. */
export const tuning: Tuning = { ...GAME_TUNING };

/** Runs something with other values in `target`, and always puts them back. */
export function withValues<V extends object, T>(
  target: V,
  changes: Partial<V>,
  run: () => T,
): T {
  const before = { ...target };
  Object.assign(target, changes);
  try {
    return run();
  } finally {
    Object.assign(target, before);
  }
}

/** Runs the simulation with other numbers. */
export const withTuning = <T>(changes: Partial<Tuning>, run: () => T): T =>
  withValues(tuning, changes, run);
