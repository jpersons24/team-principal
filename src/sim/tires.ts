import type { Compound, DryCompound, Pace, RaceEntry, Track } from "./types.ts";

export const DRY_COMPOUNDS: DryCompound[] = ["soft", "medium", "hard"];

/** Distance until a tire is worn out, at an average track and hold pace. */
const LIFE_KM: Record<Compound, number> = {
  soft: 105,
  medium: 165,
  hard: 240,
  intermediate: 170,
  wet: 190,
};

/** Seconds per lap slower than a fresh soft tire on a dry track. */
const OFFSET: Record<DryCompound, number> = {
  soft: 0,
  medium: 0.45,
  hard: 0.8,
};

const PACE_WEAR: Record<Pace, number> = { push: 1.3, hold: 1, save: 0.72 };

export function isDry(compound: Compound): compound is DryCompound {
  return compound !== "intermediate" && compound !== "wet";
}

/** Share of the tire used up in one lap, where 1 is worn out. */
export function wearPerLap(
  compound: Compound,
  track: Track,
  entry: RaceEntry,
  pace: Pace = "hold",
  wetness = 0,
): number {
  const care = 1.25 - entry.driver.ratings.tireManagement * 0.003;
  // Wet-weather tires overheat on a drying track; slicks barely wear in rain.
  const surface = isDry(compound) ? 1 - wetness * 0.5 : wetness < 0.2 ? 2.5 : 1;
  return (
    (track.lengthKm / LIFE_KM[compound]) *
    track.tireWear *
    care *
    surface *
    PACE_WEAR[pace]
  );
}

/** Seconds per lap lost to the choice of tire for the conditions. */
export function compoundPenalty(compound: Compound, wetness: number): number {
  if (compound === "wet") return 1 + (1 - wetness) * 7;
  if (compound === "intermediate") return 1 + Math.abs(wetness - 0.45) * 6;
  return OFFSET[compound] + wetness * 14;
}

/** Seconds per lap lost to wear. Past 1 the tire falls off a cliff. */
export function wearPenalty(wear: number): number {
  return 0.7 * wear + 1.3 * wear ** 2 + Math.max(0, wear - 1) * 8;
}

export function bestCompoundClass(wetness: number): "dry" | Compound {
  if (wetness < 0.185) return "dry";
  return wetness < 0.75 ? "intermediate" : "wet";
}

/** The quickest tire that lasts to the finish, or the hardest if none does. */
export function compoundForDistance(
  laps: number,
  track: Track,
  entry: RaceEntry,
  exclude?: DryCompound,
): DryCompound {
  const options = DRY_COMPOUNDS.filter((c) => c !== exclude);
  return (
    options.find((c) => laps * wearPerLap(c, track, entry) <= 0.9) ??
    options[options.length - 1]
  );
}
