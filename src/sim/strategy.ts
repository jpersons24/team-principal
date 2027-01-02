import { gaussian, type Rng } from "./rng.ts";
import {
  bestCompoundClass,
  compoundPenalty,
  DRY_COMPOUNDS,
  isDry,
  wearPenalty,
  wearPerLap,
} from "./tires.ts";
import { STOP_TIME, usualTraffic } from "./traffic.ts";
import type {
  Compound,
  DryCompound,
  PlanStyle,
  RaceEntry,
  RacePlan,
  Stint,
  Track,
} from "./types.ts";
import type { LapWeather } from "./weather.ts";

/** Where a car is in the race when its plan is made. */
export interface Situation {
  /** Laps already done. */
  lap: number;
  /** Tires that are on the car, or being fitted. Left out to choose freely. */
  fitted?: Compound;
  /** Wear of those tires. */
  wear: number;
  /** Compounds raced so far, which decides if a second one is still due. */
  used: Compound[];
  /** The wet laps to come, and none on a dry track. */
  wetStints: Stint[];
  /** Seconds lost to other cars after a stop on that lap. Else the usual. */
  traffic?: (lap: number, tires: Compound) => number;
  /** What fixing the car at the next stop saves per lap, and takes. */
  repair?: { perLap: number; seconds: number };
}

const ON_THE_GRID: Situation = { lap: 0, wear: 0, used: [], wetStints: [] };

/** Dry laps that are too few to be worth stopping for. */
const FEWEST_DRY_LAPS = 5;
/** No plan stops again sooner than this. */
const SHORTEST_STINT = 4;

/**
 * What the strategist expects of a wet track: which tires, until when. The
 * further off a change is, the further out the guess can be, and even the best
 * strategist is never sure. It says nothing about rain that has yet to start.
 */
export function forecastWetStints(
  weather: LapWeather[],
  lap: number,
  strategist: number,
  rng: Rng,
): Stint[] {
  const last = weather.length - 1;
  const error = 1 + gaussian(rng) * (0.06 + (100 - strategist) * 0.004);
  // What happens after the flag is a guess too: nobody knows the track will
  // stay wet to the end.
  const extra = 3 + rng() * 15;
  const classAt = (n: number) => bestCompoundClass(weather[n].wetness);
  const stints: Stint[] = [];
  const need = { dry: 0, intermediate: 1, wet: 2 };
  let from = Math.min(lap + (lap === 0 ? 0 : 1), last);
  while (from <= last) {
    const compound = classAt(from);
    if (compound === "dry") break;
    // Rain comes and goes in strength, which is no reason to change twice.
    const end = weather.findLastIndex(
      (w) => need[bestCompoundClass(w.wetness)] >= need[compound],
    );
    const until = end === last ? last + extra : end;
    const guess = Math.round(lap + (until - lap) * Math.max(0.4, error));
    const endLap = Math.min(last, Math.max(lap + 2, guess));
    if (endLap > (stints.at(-1)?.endLap ?? lap)) {
      stints.push({ compound, endLap });
    }
    from = end + 1;
  }
  return stints;
}

interface Candidate {
  compounds: DryCompound[];
  stops: number;
  /** Expected seconds lost to tires, stops and the traffic after them. */
  cost: number;
  /** Wear at the end of each stint. */
  wear: number;
  laps: number[];
}

function sequences(length: number): DryCompound[][] {
  if (length === 0) return [[]];
  return sequences(length - 1).flatMap((rest) =>
    DRY_COMPOUNDS.map((compound) => [...rest, compound]),
  );
}

const SEQUENCES = [1, 2, 3, 4].flatMap(sequences);

function evaluate(
  compounds: DryCompound[],
  totalLaps: number,
  startWear: number,
  track: Track,
  /** Wear per lap of each compound, which is the slow part to work out. */
  wearRates: Record<DryCompound, number>,
): Candidate {
  // Stints sized so every tire ends equally worn.
  const rates = compounds.map((c) => wearRates[c]);
  const wear =
    (totalLaps + startWear / rates[0]) /
    rates.reduce((sum, r) => sum + 1 / r, 0);
  const averagePenalty = (from: number) =>
    [0.125, 0.375, 0.625, 0.875].reduce(
      (sum, share) => sum + wearPenalty(from + (wear - from) * share),
      0,
    ) / 4;
  const firstPenalty = averagePenalty(startWear);
  const laterPenalty = averagePenalty(0);
  const laps = rates.map((rate, i) =>
    i === 0 ? Math.max(1, (wear - startWear) / rate) : wear / rate,
  );
  const stops = compounds.length - 1;
  const scale = track.baseLap / 90;
  const cost = compounds.reduce(
    (sum, c, i) =>
      sum +
      scale *
        laps[i] *
        (compoundPenalty(c, 0) + (i ? laterPenalty : firstPenalty)),
    stops * (track.pitLoss + STOP_TIME + usualTraffic(track)),
  );
  return { compounds, stops, cost, wear, laps };
}

const cheapest = (list: Candidate[]) =>
  list.reduce((best, c) => (c.cost < best.cost ? c : best));

/** The rules require two different dry compounds, unless it has been wet. */
export function isLegal(compounds: Compound[], used: Compound[] = []): boolean {
  const all = [...used, ...compounds];
  return !all.every(isDry) || new Set(all).size > 1;
}

/** Every sensible way to cover the dry laps from `lap` to the flag. */
function dryCandidates(
  track: Track,
  entry: RaceEntry,
  { lap, fitted, wear, used }: Situation,
): Candidate[] {
  const wearRates = {
    soft: wearPerLap("soft", track, entry),
    medium: wearPerLap("medium", track, entry),
    hard: wearPerLap("hard", track, entry),
  };
  return SEQUENCES.filter(
    (compounds) =>
      (!fitted || compounds[0] === fitted) && isLegal(compounds, used),
  ).map((compounds) =>
    evaluate(compounds, track.laps - lap, wear, track, wearRates),
  );
}

/** Leaves out plans with very short stints, if there are any others. */
function sensible(list: Candidate[]): Candidate[] {
  const long = list.filter((c) =>
    c.laps.slice(1).every((laps) => laps >= SHORTEST_STINT),
  );
  return long.length > 0 ? long : list;
}

function toStints(
  { compounds, laps }: Candidate,
  lap: number,
  lastLap: number,
): Stint[] {
  let total = lap;
  return compounds.map((compound, i) => {
    total += laps[i];
    const last = i === compounds.length - 1;
    return { compound, endLap: last ? lastLap : Math.round(total) };
  });
}

/** Three ways to cover the dry laps from `lap` to the flag. */
function planDryLaps(
  track: Track,
  entry: RaceEntry,
  rng: Rng,
  now: Situation,
): Record<PlanStyle, Stint[]> {
  const misjudgement = (100 - entry.strategist) * 0.07;
  const candidates = sensible(
    dryCandidates(track, entry, now).map((candidate) => ({
      ...candidate,
      cost: candidate.cost + gaussian(rng) * misjudgement,
    })),
  );

  const balanced = cheapest(candidates);

  // Fewest stops that do not wear the tires out, with the most in reserve.
  const withStops = (stops: number) =>
    candidates.filter((c) => c.stops === stops);
  const leastWorn = (list: Candidate[]) =>
    list.reduce((best, c) => (c.wear < best.wear - 1e-9 ? c : best));
  const safe =
    [0, 1, 2, 3]
      .map(withStops)
      .filter((list) => list.length > 0)
      .map(leastWorn)
      .find((c) => c.wear <= 0.95) ?? leastWorn(candidates);

  const more = withStops(Math.min(3, balanced.stops + 1));
  const aggressive = more.length > 0 ? cheapest(more) : balanced;

  return {
    safe: toStints(safe, now.lap, track.laps),
    balanced: toStints(balanced, now.lap, track.laps),
    aggressive: toStints(aggressive, now.lap, track.laps),
  };
}

/**
 * What a whole plan should cost in seconds, and how worn each set of tires is
 * at the end, for a car that holds its pace on a track this wet on each lap.
 */
export function estimatePlan(
  track: Track,
  entry: RaceEntry,
  stints: Stint[],
  wetness: number[],
  /** Laps already done, and the wear of the tires that are on. */
  now: { lap: number; wear: number } = { lap: 0, wear: 0 },
): { seconds: number; wear: number[] } {
  const scale = track.baseLap / 90;
  let seconds = (stints.length - 1) * (track.pitLoss + STOP_TIME);
  const wear = stints.map(({ compound, endLap }, i) => {
    let worn = i === 0 ? now.wear : 0;
    for (
      let lap = (stints[i - 1]?.endLap ?? now.lap) + 1;
      lap <= endLap;
      lap++
    ) {
      const wet = wetness[lap];
      seconds += scale * (compoundPenalty(compound, wet) + wearPenalty(worn));
      worn += wearPerLap(compound, track, entry, "hold", wet);
    }
    return worn;
  });
  return { seconds, wear };
}

export interface TimedPlan {
  stints: Stint[];
  /** Seconds lost to tires and stops, only good for comparing plans. */
  seconds: number;
}

/**
 * What a plan costs from here, traffic after the stops included, with a stop on
 * the next lap that much cheaper. Comes with how worn each set of tires gets.
 */
function assess(
  track: Track,
  entry: RaceEntry,
  stints: Stint[],
  wetness: number[],
  now: Pick<Situation, "lap" | "wear" | "traffic" | "repair">,
  stopNowSaves = 0,
): { seconds: number; wear: number[] } {
  const { seconds, wear } = estimatePlan(track, entry, stints, wetness, now);
  const stopsNow = stints.length > 1 && stints[0].endLap === now.lap + 1;
  const traffic = stints
    .slice(1)
    .reduce(
      (sum, { compound }, i) =>
        sum +
        (now.traffic?.(stints[i].endLap, compound) ?? usualTraffic(track)),
      0,
    );
  const { perLap, seconds: takes } = now.repair ?? { perLap: 0, seconds: 0 };
  const repaired =
    stints.length > 1
      ? Math.max(0, perLap * (track.laps - stints[0].endLap) - takes)
      : 0;
  return {
    seconds: seconds + traffic - repaired - (stopsNow ? stopNowSaves : 0),
    wear,
  };
}

/** The seconds alone, for when the tires do not matter. */
export const timePlan = (...args: Parameters<typeof assess>): number =>
  assess(...args).seconds;

/** Makes a plan that wears tires out worse than any that does not. */
const wornOut = (wear: number) => (wear > 1 ? 1000 * wear : 0);

/**
 * The fastest way to the flag for each number of stops, quickest first. Tires
 * only wear out in it if that cannot be helped with so few stops. Unlike
 * a strategist's plans it has no misjudgement in it, other than a wet track
 * that dries sooner or later than forecast.
 */
export function fastestPlans(
  track: Track,
  entry: RaceEntry,
  wetness: number[],
  now: Situation,
  stopNowSaves = 0,
): TimedPlan[] {
  const time = (stints: Stint[]) =>
    timePlan(track, entry, stints, wetness, now, stopNowSaves);
  const inWet = now.wetStints.length > 0 && !(now.fitted && isDry(now.fitted));
  const wet = inWet ? planWetLaps(track, entry, now) : [];
  const dryFrom = wet.at(-1)?.endLap ?? now.lap;
  if (inWet && track.laps - dryFrom < FEWEST_DRY_LAPS) {
    const last = { ...wet[wet.length - 1], endLap: track.laps };
    const stints = [...wet.slice(0, -1), last];
    return [{ stints, seconds: time(stints) }];
  }

  const costOf = (stints: Stint[]) => {
    const { seconds, wear } = assess(
      track,
      entry,
      stints,
      wetness,
      now,
      stopNowSaves,
    );
    return wear.reduce((sum, w) => sum + wornOut(w), seconds);
  };
  /** Moves the stops a lap at a time for as long as that helps. */
  const tune = (start: Stint[]) => {
    let best = { stints: start, cost: costOf(start) };
    for (let better = true; better;) {
      better = false;
      for (let i = wet.length; i < best.stints.length - 1; i++) {
        for (const by of [-1, 1]) {
          const endLap = best.stints[i].endLap + by;
          const from = best.stints[i - 1]?.endLap ?? now.lap;
          if (endLap <= from || endLap >= best.stints[i + 1].endLap) continue;
          const stints = best.stints.map((s, n) =>
            n === i ? { ...s, endLap } : s,
          );
          const cost = costOf(stints);
          if (cost < best.cost - 1e-9) {
            best = { stints, cost };
            better = true;
          }
        }
      }
    }
    return best;
  };

  const options = (from: Situation, before: Stint[]): Stint[][] => {
    const list = sensible(dryCandidates(track, entry, from));
    return [0, 1, 2, 3].flatMap((stops) =>
      list
        .filter((c) => c.stops === stops)
        .sort((a, b) => a.cost + wornOut(a.wear) - b.cost - wornOut(b.wear))
        .slice(0, 3)
        .map((c) => [...before, ...toStints(c, from.lap, track.laps)]),
    );
  };
  const plans = options(
    inWet
      ? {
          lap: dryFrom,
          wear: 0,
          used: [...now.used, wet[0].compound],
          wetStints: [],
        }
      : now,
    wet,
  );
  const hurry = stopNowSaves > 0 || (now.repair?.perLap ?? 0) > 0;
  if (hurry && !inWet && now.fitted && track.laps - now.lap > 2) {
    const lap = now.lap + 1;
    const used = [...now.used, now.fitted];
    const after = { lap, wear: 0, used, wetStints: [] };
    plans.push(...options(after, [{ compound: now.fitted, endLap: lap }]));
  }
  const best = new Map<number, ReturnType<typeof tune>>();
  for (const plan of plans.map(tune)) {
    const stops = plan.stints.length - 1;
    const other = best.get(stops);
    if (!other || plan.cost < other.cost) best.set(stops, plan);
  }
  return [...best.values()]
    .sort((a, b) => a.cost - b.cost)
    .map(({ stints }) => ({ stints, seconds: time(stints) }));
}

/** Splits a stint into equal parts, for a fresh set of the same tires. */
function split({ compound, endLap }: Stint, from: number, parts: number) {
  return Array.from({ length: parts }, (_, i): Stint => ({
    compound,
    endLap: Math.round(from + ((endLap - from) * (i + 1)) / parts),
  }));
}

/** Tires for the wet laps, changed if one set would not last. */
function planWetLaps(
  track: Track,
  entry: RaceEntry,
  { lap, fitted, wear, wetStints }: Situation,
): Stint[] {
  // Whatever is on the car stays on for the first part.
  const stints = wetStints.map((s) => ({ ...s }));
  if (fitted) stints[0].compound = fitted;
  const merged = stints.filter(
    (s, i) => s.compound !== stints[i + 1]?.compound,
  );
  return merged.flatMap((stint, i) => {
    const from = merged[i - 1]?.endLap ?? lap;
    const rate = wearPerLap(stint.compound, track, entry, "hold", 0.5);
    const total = (stint.endLap - from) * rate + (i === 0 ? wear : 0);
    return split(stint, from, Math.max(1, Math.ceil(total - 0.05)));
  });
}

/**
 * The strategist's three plans from here to the flag. A better strategist
 * misjudges them less.
 */
export function recommendPlans(
  track: Track,
  entry: RaceEntry,
  rng: Rng,
  now: Situation = ON_THE_GRID,
): Record<PlanStyle, RacePlan> {
  const plans = (stints: Record<PlanStyle, Stint[]>) => ({
    safe: { style: "safe" as const, stints: stints.safe },
    balanced: { style: "balanced" as const, stints: stints.balanced },
    aggressive: { style: "aggressive" as const, stints: stints.aggressive },
  });
  // On slicks in the wet, the driver has been told to wait for a dry track.
  if (now.wetStints.length === 0 || (now.fitted && isDry(now.fitted))) {
    return plans(planDryLaps(track, entry, rng, now));
  }

  const wet = planWetLaps(track, entry, now);
  const dryFrom = wet[wet.length - 1].endLap;
  if (track.laps - dryFrom < FEWEST_DRY_LAPS) {
    // Wet tires to the flag. The only gamble left is an extra fresh set.
    const last = { ...wet[wet.length - 1], endLap: track.laps };
    const from = wet[wet.length - 2]?.endLap ?? now.lap;
    const toFlag = [...wet.slice(0, -1), last];
    const fresh = [...wet.slice(0, -1), ...split(last, from, 2)];
    const canStop = track.laps - from >= SHORTEST_STINT * 3;
    return plans({
      safe: toFlag,
      balanced: toFlag,
      aggressive: canStop ? fresh : toFlag,
    });
  }

  const dry = planDryLaps(track, entry, rng, {
    lap: dryFrom,
    wear: 0,
    used: [...now.used, wet[0].compound],
    wetStints: [],
  });
  return plans({
    safe: [...wet, ...dry.safe],
    balanced: [...wet, ...dry.balanced],
    aggressive: [...wet, ...dry.aggressive],
  });
}
