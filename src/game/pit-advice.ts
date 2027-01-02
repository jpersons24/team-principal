import { planLeft, replan } from "../sim/race.ts";
import { estimatePlan, isLegal } from "../sim/strategy.ts";
import type { PlanStyle, Stint } from "../sim/types.ts";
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

/**
 * How many stops each of the strategist's plans has from here. Null while a
 * stop the player called is coming, as the plans are made after it.
 */
export function stopsByStyle(
  race: LiveRace,
  driverId: string,
): Record<PlanStyle, number> | null {
  const coming = comingStop(race, driverId);
  const { lap, before, car } = planStart(race, driverId);
  // Too late to change, so it happens whatever the plan.
  const fixed = coming !== null && coming.lap < lap;
  if (coming?.called && !fixed) return null;
  const stops = (style: PlanStyle) => {
    const same = !car.plan.custom && car.plan.style === style;
    const stints = same ? planLeft(car) : replan(before, car, style).stints;
    return stints.length - 1 + (fixed ? 1 : 0);
  };
  return {
    safe: stops("safe"),
    balanced: stops("balanced"),
    aggressive: stops("aggressive"),
  };
}
