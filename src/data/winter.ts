// What happens between two seasons. All invented for balance: the tests play
// several seasons in a row to see whether a team can keep going.

const MILLION = 1_000_000;

/** Paid out after the last race, by place in the team championship. */
export const PLACE_MONEY = [60, 54, 49, 44, 39, 35, 31, 27, 23, 19, 15, 12].map(
  (millions) => millions * MILLION,
);

/** For letting a driver go early: a share of the pay for each season left. */
export const RELEASE_SHARE = 0.5;

/** What the league makes sure every team has left for its first races. */
export const LEAGUE_SUPPORT_LEFT = 2 * MILLION;

/** What is left of a car's gains when it is redesigned for a new season. */
export const CAR_KEEPS = 0.5;

/** Reputation lost when debts are written off after the last race. */
export const DEBT_REPUTATION = 20;

/** How much rival cars and engines move in a winter, in rating points. */
export const RIVAL_CAR_SPREAD = 1.5;
export const ENGINE_SPREAD = 1.8;
export const ENGINE_MOST = 4;
/** Added to an engine's price for each point it gained since 2026. */
export const ENGINE_PRICE = 0.03;

/** Points each rating moves in a winter, by the age a driver turns next. */
export const AGING: { upTo: number; by: number }[] = [
  { upTo: 22, by: 1.2 },
  { upTo: 25, by: 0.7 },
  { upTo: 30, by: 0.2 },
  { upTo: 34, by: -0.3 },
  { upTo: 38, by: -0.8 },
  { upTo: Infinity, by: -1.3 },
];
export const AGING_SPREAD = 0.8;
/** Nobody drops further than this below where they were in 2026. */
export const MOST_AGED = 10;

/**
 * What a driver asks for in a season: a base salary that grows with every
 * point of ability above 72.
 */
export const SALARY = { base: 0.9 * MILLION, from: 72, growth: 0.22 };
/** Young drivers are cheap, as they still make mistakes. */
export const YOUNG = { upTo: 24, share: 0.5 };
/** Backers stop paying for a driver who is good enough without them. */
export const BACKED_UP_TO = 75.5;
/** Below this, a fallen star asks for no more than any other driver. */
export const STAR_FROM = 79;
