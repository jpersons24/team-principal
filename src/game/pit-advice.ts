import { planLeft, replan, trafficFor } from "../sim/race.ts";
import { estimatePlan, isLegal, timePlan } from "../sim/strategy.ts";
import { ALL_COMPOUNDS } from "../sim/tires.ts";
import type { Compound, PlanStyle, Stint } from "../sim/types.ts";
import {
  carOf,
  comingStop,
  currentLap,
  nextCall,
  planStart,
  underSafetyCar,
  type LiveRace,
} from "./race-day.ts";
import { raceForecast } from "./weather-outlook.ts";

/** Seconds a call must cost before the strategist speaks up. */
export const BIG_MISTAKE = 12;

export interface PitWarning {
  /** Stopping at all is the mistake, or only the choice of tires. */
  about: "stop" | "tires";
  /** Seconds lost over the rest of the race. */
  cost: number;
  /** The tires to take instead. */
  better: Compound;
}

/**
 * What the strategist has against a call, if it looks like a big mistake. It
 * compares the rest of the race with and without the call.
 */
export function pitWarning(
  race: LiveRace,
  driverId: string,
  tires: Compound,
): PitWarning | null {
  const coming = comingStop(race, driverId);
  const lap = coming?.lap ?? nextCall(race, driverId);
  const { track } = race.state.setup;
  if (lap >= track.laps) return null;
  const state = race.past.get(lap)?.before ?? race.state;
  const car = state.cars[carOf(race, driverId).index];
  if (car.puncture || car.damage > 0 || car.retired) return null;

  const { wetness } = raceForecast(race.state);
  const traffic = trafficFor({ ...state, lap: lap - 1 }, car);
  const now = { lap: lap - 1, wear: car.tireWear, traffic };
  const cost = (stints: Stint[]) =>
    timePlan(track, car.entry, stints, wetness, now);
  const costOf = (fitted: Compound) => {
    const { stints } = replan({ ...state, lap }, car, car.plan.style, fitted);
    const cheap = underSafetyCar(race) ? track.pitLoss / 2 : 0;
    const first = { compound: car.compound, endLap: lap };
    return cost([first, ...stints]) - cheap;
  };

  const costs = ALL_COMPOUNDS.map((c) => ({ tires: c, cost: costOf(c) }));
  const best = costs.reduce((a, b) => (b.cost < a.cost ? b : a));
  if (!coming) {
    const plan = planLeft(car);
    const waiting = cost(plan.filter((s, i) => i > 0 || s.endLap >= lap));
    if (best.cost - waiting > BIG_MISTAKE) {
      return { about: "stop", cost: best.cost - waiting, better: best.tires };
    }
  }
  const extra = costs.find((c) => c.tires === tires)!.cost - best.cost;
  return extra > BIG_MISTAKE
    ? { about: "tires", cost: extra, better: best.tires }
    : null;
}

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
  const { wetness } = raceForecast(race.state);
  const now = { lap: lap - 1, wear: car.tireWear };
  const { wear } = estimatePlan(track, car.entry, stints, wetness, now);
  const compounds = stints.map((stint) => stint.compound);
  return {
    used: wear.map((share) => Math.round(share * 100)),
    problem: isLegal(compounds, car.compoundsUsed)
      ? null
      : "A dry race needs two kinds of tires. Without a stop for others, the driver has to make one just before the finish.",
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
