// How quickly results change the player's drivers. Invented for balance. The
// tests play whole seasons to see whether the changes stay small.

/** The most a season of bad results can take off a rating. */
export const MOST_LOST = 3;

/** The most one race can move a rating towards its next point. */
export const MOST_PER_RACE = 0.4;

/** How fast drivers gain and lose, by the age they turn this season. */
export const LEARNING: { upTo: number; gains: number; losses: number }[] = [
  { upTo: 23, gains: 2.2, losses: 1.2 },
  { upTo: 27, gains: 1.9, losses: 1.35 },
  { upTo: 32, gains: 1.5, losses: 1.5 },
  { upTo: Infinity, gains: 1.1, losses: 1.8 },
];

/**
 * Seconds per lap between two cars that make one of them a clear favorite.
 * Fitted to simulated seasons, so that nobody beats their expected place on
 * average.
 */
export const FAVORITE_GAP = 0.2;

export const PACE = { perPlace: 0.06, teammate: 0.2 };
/** Wet races are rare, so each one counts for more. */
export const WET_WEIGHT = 4;
export const CLEAN_RACE = 0.12;
export const MISTAKE = { spin: 0.35, damage: 0.4, crash: 0.5 };
export const RACECRAFT = { duels: 0.14, contact: 0.2 };
export const TIRES = {
  /** A stint that uses at least this share of the tires is a long one. */
  longStint: 0.7,
  perLongStint: 0.045,
  perWornOutLap: 0.05,
  puncture: 0.35,
};
