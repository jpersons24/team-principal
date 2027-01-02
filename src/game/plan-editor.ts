import type { RaceSetup } from "../sim/race-types.ts";
import { estimatePlan, isLegal, timePlan } from "../sim/strategy.ts";
import { isDry } from "../sim/tires.ts";
import type { Compound, Stint } from "../sim/types.ts";
import type { TrackPhase, WeatherOutlook } from "./weather-outlook.ts";

// Changes to a plan, before or during the race. Each returns new stints that still cover
// every lap, so any mix of edits is a plan a car can drive.

export const MOST_STINTS = 6;

export const setTires = (stints: Stint[], i: number, compound: Compound) =>
  stints.map((stint, n) => (n === i ? { ...stint, compound } : stint));

/** Moves the stop that ends a stint, at most up to the stops around it. */
export function moveStop(stints: Stint[], i: number, lap: number): Stint[] {
  const earliest = (stints[i - 1]?.endLap ?? 0) + 1;
  const latest = stints[i + 1].endLap - 1;
  const endLap = Math.min(latest, Math.max(earliest, lap));
  return stints.map((stint, n) => (n === i ? { ...stint, endLap } : stint));
}

/** The stint before takes over the laps, or the one after for the first. */
export function removeStint(stints: Stint[], i: number): Stint[] {
  const { endLap } = stints[i];
  return stints
    .map((stint, n) => (n === i - 1 ? { ...stint, endLap } : stint))
    .filter((_, n) => n !== i);
}

/** Splits the longest stint in two, counting only the laps after `done`. */
export function addStop(stints: Stint[], done = 0): Stint[] {
  const start = (i: number) => stints[i - 1]?.endLap ?? done;
  const length = (i: number) => stints[i].endLap - start(i);
  const longest = stints.reduce(
    (best, _, i) => (length(i) > length(best) ? i : best),
    0,
  );
  const half = start(longest) + Math.floor(length(longest) / 2);
  return stints.flatMap((stint, i) =>
    i === longest ? [{ ...stint, endLap: half }, stint] : [stint],
  );
}

export const samePlan = (a: Stint[], b: Stint[]) =>
  a.length === b.length &&
  a.every(
    ({ compound, endLap }, i) =>
      compound === b[i].compound && endLap === b[i].endLap,
  );

const kindOf = (compound: Compound): TrackPhase["tires"] =>
  isDry(compound) ? "slicks" : compound;

/** Tires a car can start on: the ones made for the track at the start. */
export const canStartOn = ({ phases }: WeatherOutlook, compound: Compound) =>
  kindOf(compound) === phases[0].tires;

const TRACK = { wet: "soaked", intermediate: "damp", slicks: "dry" };

export interface PlanReview {
  /** Why the plan breaks the rules, if it does. */
  problem: string | null;
  stints: {
    /** Percent of the tires used up by the end. */
    used: number;
    warning: string | null;
  }[];
  /** Expected seconds slower than the other plan. Null if it cannot be said. */
  slower: number | null;
}

/** What the strategist thinks of a plan, compared with one of their own. */
export function reviewPlan(
  { track, entries }: RaceSetup,
  driverId: string,
  stints: Stint[],
  outlook: WeatherOutlook,
  other: Stint[],
): PlanReview {
  const entry = entries.find((e) => e.driver.id === driverId)!;
  const time = (list: Stint[]) =>
    timePlan(track, entry, list, outlook.wetness, { lap: 0, wear: 0 });
  const { wear } = estimatePlan(track, entry, stints, outlook.wetness);
  const legal = isLegal(stints.map((s) => s.compound));

  const rows = stints.map(({ compound }, i) => {
    const from = (stints[i - 1]?.endLap ?? 0) + 1;
    const phase = outlook.phases.find((p) => p.endLap >= from)!;
    let warning: string | null = null;
    if (wear[i] > 1) {
      warning =
        "Too long for these tires. The driver will have to stop early unless you save them.";
    } else if (i > 0 && phase.tires !== kindOf(compound)) {
      warning = `The track should be ${TRACK[phase.tires]} on lap ${from}, so your strategist may wait or pick other tires.`;
    }
    return { used: Math.round(wear[i] * 100), warning };
  });
  return {
    problem: legal
      ? null
      : "A dry race needs at least two different kinds of tires.",
    stints: rows,
    slower:
      legal && rows.every((r) => !r.warning)
        ? Math.round(time(stints) - time(other))
        : null,
  };
}
