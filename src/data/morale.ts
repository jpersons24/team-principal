// How good and bad days change the mood, and what the mood does. Invented for
// balance. The tests play whole seasons to see whether every score moves, and
// whether a team can come back from a losing streak.

/** Scores from this one up help, and scores below the other one hurt. */
export const HAPPY = 70;
export const UNHAPPY = 40;

/** What a mood adds to something: nothing at all between happy and unhappy. */
export interface MoodEffect {
  happy: number;
  unhappy: number;
}

/** Rating points for the player's people during a race. */
export const CREW_MOOD: MoodEffect = { happy: 5, unhappy: -15 };
export const STRATEGIST_MOOD: MoodEffect = { happy: 4, unhappy: -8 };
export const ENGINEER_MOOD: MoodEffect = { happy: 2, unhappy: -4 };
/** Added to how fast a driver learns, for their own mood and the race team's. */
export const LEARNING_MOOD: MoodEffect = { happy: 0.1, unhappy: -0.25 };
export const TEACHING_MOOD: MoodEffect = { happy: 0.05, unhappy: -0.1 };
/** Added to what new sponsors pay. */
export const OFFICE_MOOD: MoodEffect = { happy: 0.03, unhappy: -0.05 };

/**
 * Feelings fade: after every race a score moves back towards the start by this
 * share of the distance. A losing streak has a floor because of it, and a
 * winning streak a ceiling. Bad days fade faster, so there is a way back.
 */
export const FADING = { good: 0.1, bad: 0.15 };
/** The share that is left of it after a winter. */
export const AFTER_WINTER = 0.5;

export const RESULT_MORALE = {
  /**
   * For each place better or worse than the car should manage. A slow car beats
   * that more often than not, as others retire, so better counts for less.
   */
  better: 0.5,
  worse: 0.75,
  best: 5,
  worst: -5,
  win: 3,
  podium: 2,
};

export const DRIVER_MORALE = {
  brokeDown: -3,
  crashed: -2,
  teammate: 1,
  /** Ahead of a teammate with number one status, and still second to them. */
  aheadOfNumberOne: -1,
  letPast: -2,
  /** Only one of the two gets training. */
  training: 1,
};

export const DEVELOPMENT_MORALE = {
  works: 2,
  fails: -4,
  rushing: -6,
  twoParts: -1,
  idle: -1,
};

export const RACE_TEAM_MORALE = {
  bothOut: -2,
  backed: 1,
  overruled: -2,
  /** Calls in a race before it says something about the player. */
  calls: 2,
};

export const PIT_CREW_MORALE = {
  cleanStops: 1,
  slowStop: -5,
  worst: -10,
  crash: -1,
};

export const OFFICE_MORALE = {
  bonus: 1,
  noBonus: -1,
  shortOfMoney: -2,
  debt: -3,
  /** With money for fewer races than this, people fear for their jobs. */
  races: 3,
};

/** A better building to work in. */
export const NEW_BUILDING = 3;
