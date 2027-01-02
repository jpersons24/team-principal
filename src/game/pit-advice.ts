import { estimatePlan, isLegal } from "../sim/strategy.ts";
import type { Stint } from "../sim/types.ts";
import { asSeen } from "./conditions.ts";
import {
  carOf,
  comingStop,
  currentLap,
  planStart,
  type LiveRace,
} from "./race-day.ts";
import { raceForecast } from "./weather-outlook.ts";

export interface PlanCheck {
  /** Percent of each set of tires used up by the end of its stint. */
  used: number[];
  /** Why the plan breaks the rules, if it does. */
  problem: string | null;
}

/** What the strategist expects of the rest of a driver's plan. */
export function checkPlan(
  race: LiveRace,
  driverId: string,
  stints: Stint[],
): PlanCheck {
  const { track } = race.state.setup;
  const lap = comingStop(race, driverId)
    ? currentLap(race, driverId)
    : planStart(race, driverId).lap;
  const state = race.past.get(lap)?.before ?? race.state;
  const car = state.cars[carOf(race, driverId).index];
  const { wetness } = raceForecast(asSeen(race));
  const now = { lap: lap - 1, wear: car.tireWear };
  const { wear } = estimatePlan(track, car.entry, stints, wetness, now);
  const compounds = stints.map((stint) => stint.compound);
  return {
    used: wear.map((share) => Math.round(share * 100)),
    problem: isLegal(compounds, car.compoundsUsed)
      ? null
      : "A dry race needs two kinds of tires. Without a stop for others, the driver is disqualified.",
  };
}
