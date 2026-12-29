import { gaussian, type Rng } from "./rng.ts";
import {
  compoundPenalty,
  DRY_COMPOUNDS,
  wearPenalty,
  wearPerLap,
} from "./tires.ts";
import type {
  DryCompound,
  PlanStyle,
  RaceEntry,
  RacePlan,
  Track,
} from "./types.ts";

interface Candidate {
  compounds: DryCompound[];
  stops: number;
  /** Expected seconds lost to tires and stops. */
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

// The rules require two different dry compounds in a dry race.
const SEQUENCES = [2, 3, 4]
  .flatMap(sequences)
  .filter((compounds) => new Set(compounds).size > 1);

function evaluate(
  compounds: DryCompound[],
  track: Track,
  entry: RaceEntry,
): Candidate {
  // Stints sized so every tire ends equally worn.
  const rates = compounds.map((c) => wearPerLap(c, track, entry));
  const wear = track.laps / rates.reduce((sum, r) => sum + 1 / r, 0);
  const averageWearPenalty =
    [0.125, 0.375, 0.625, 0.875].reduce(
      (sum, share) => sum + wearPenalty(wear * share),
      0,
    ) / 4;
  const laps = rates.map((rate) => wear / rate);
  const stops = compounds.length - 1;
  const cost = compounds.reduce(
    (sum, c, i) => sum + laps[i] * (compoundPenalty(c, 0) + averageWearPenalty),
    stops * (track.pitLoss + 2.8),
  );
  return { compounds, stops, cost, wear, laps };
}

const cheapest = (list: Candidate[]) =>
  list.reduce((best, c) => (c.cost < best.cost ? c : best));

function toPlan(
  style: PlanStyle,
  { compounds, laps }: Candidate,
  track: Track,
): RacePlan {
  let total = 0;
  return {
    style,
    stints: compounds.map((compound, i) => {
      total += laps[i];
      const last = i === compounds.length - 1;
      return { compound, endLap: last ? track.laps : Math.round(total) };
    }),
  };
}

/** The strategist's three plans. A better strategist misjudges them less. */
export function recommendPlans(
  track: Track,
  entry: RaceEntry,
  rng: Rng,
): Record<PlanStyle, RacePlan> {
  const misjudgement = (100 - entry.strategist) * 0.07;
  const candidates = SEQUENCES.map((compounds) => {
    const candidate = evaluate(compounds, track, entry);
    candidate.cost += gaussian(rng) * misjudgement;
    return candidate;
  });

  const balanced = cheapest(candidates);

  // Fewest stops that do not wear the tires out, with the most in reserve.
  const withStops = (stops: number) =>
    candidates.filter((c) => c.stops === stops);
  const leastWorn = (list: Candidate[]) =>
    list.reduce((best, c) => (c.wear < best.wear - 1e-9 ? c : best));
  const safe =
    [1, 2, 3]
      .map((stops) => leastWorn(withStops(stops)))
      .find((c) => c.wear <= 0.95) ?? leastWorn(candidates);

  const aggressive = cheapest(withStops(Math.min(3, balanced.stops + 1)));

  return {
    safe: toPlan("safe", safe, track),
    balanced: toPlan("balanced", balanced, track),
    aggressive: toPlan("aggressive", aggressive, track),
  };
}
