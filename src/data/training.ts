import type { TrainedRating } from "../sim/types.ts";

// What it takes to train a driver. Invented for balance, like all prices.

const MILLION = 1_000_000;

export const TRAINING_RACES = 3;

/** The first time a driver trains a rating, and what each time after adds. */
export const TRAINING_COST = {
  research: 15,
  researchMore: 10,
  money: 0.4 * MILLION,
  moneyMore: 0.2 * MILLION,
};

/** The chance of a second point, by simulator level. */
export const SECOND_POINT = [0.1, 0.25, 0.4, 0.55, 0.7];

/** What a driver can work on. Consistency comes from the simulator itself. */
export const PROGRAMS: Record<TrainedRating, string> = {
  pace: "Faster laps, in qualifying and the race.",
  tireManagement: "Tires that last longer.",
  wetWeather: "Less time lost when it rains.",
  racecraft: "Better odds when passing and defending.",
};
