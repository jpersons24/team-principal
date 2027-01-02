import { RUNNING_COST_PER_RACE, STARTING_BUDGET } from "../data/economy.ts";
import { withValues } from "../sim/tuning.ts";

const MILLION = 1_000_000;

/**
 * Money in the game that the lab can change, next to the numbers in src/data.
 * The game itself always runs on GAME_PRICES: to change it, change src/data.
 */
export interface Prices {
  /** In millions. */
  startingBudget: number;
  /** In millions, for each race. */
  runningCost: number;
  /** The rest multiplies what is in src/data, where 1 leaves it as it is. */
  prizeMoney: number;
  placeMoney: number;
  sponsorPay: number;
  engines: number;
  /** Drivers and technical directors. Not what a driver's backers pay. */
  salaries: number;
  parts: number;
  facilities: number;
  training: number;
  repairs: number;
}

export const GAME_PRICES: Readonly<Prices> = {
  startingBudget: STARTING_BUDGET / MILLION,
  runningCost: RUNNING_COST_PER_RACE / MILLION,
  prizeMoney: 1,
  placeMoney: 1,
  sponsorPay: 1,
  engines: 1,
  salaries: 1,
  parts: 1,
  facilities: 1,
  training: 1,
  repairs: 1,
};

/** What the rules read. Only withPrices changes it. */
export const prices: Prices = { ...GAME_PRICES };

/** Applies the rules with other prices, and always puts the game's back. */
export const withPrices = <T>(changes: Partial<Prices>, run: () => T): T =>
  withValues(prices, changes, run);

export const startingBudget = () => prices.startingBudget * MILLION;
export const runningCost = () => prices.runningCost * MILLION;

/** A salary at today's prices. Backers who pay the team are not affected. */
export const salaryAt = (salary: number) =>
  salary > 0 ? salary * prices.salaries : salary;
