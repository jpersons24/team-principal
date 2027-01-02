import { tuning } from "./tuning.ts";
import type { Compound, DryCompound, Pace, RaceEntry, Track } from "./types.ts";

export const DRY_COMPOUNDS: DryCompound[] = ["soft", "medium", "hard"];
export const ALL_COMPOUNDS: Compound[] = [
  ...DRY_COMPOUNDS,
  "intermediate",
  "wet",
];

/** Distance until a tire is worn out, at an average track and hold pace. */
const lifeKm = (compound: Compound): number => {
  switch (compound) {
    case "soft":
      return tuning.softLife;
    case "medium":
      return tuning.mediumLife;
    case "hard":
      return tuning.hardLife;
    case "intermediate":
      return 170;
    case "wet":
      return 190;
  }
};

/** Seconds per lap slower than a fresh soft tire on a dry track. */
const offset = (compound: DryCompound): number =>
  compound === "soft"
    ? 0
    : compound === "medium"
      ? tuning.mediumOffset
      : tuning.hardOffset;

const paceWear = (pace: Pace): number => {
  switch (pace) {
    case "push":
      return tuning.pushWear;
    case "hold":
      return 1;
    case "save":
      return tuning.saveWear;
    case "defend":
      return 1.15;
  }
};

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
    (track.lengthKm / lifeKm(compound)) *
    track.tireWear *
    care *
    surface *
    paceWear(pace)
  );
}

/** Seconds per lap lost to the choice of tire for the conditions. */
export function compoundPenalty(compound: Compound, wetness: number): number {
  if (compound === "wet") return 1 + (1 - wetness) * 7;
  if (compound === "intermediate") return 1 + Math.abs(wetness - 0.45) * 6;
  return offset(compound) + wetness * 14;
}

/** Seconds per lap lost to wear. Past 1 the tire falls off a cliff. */
export function wearPenalty(wear: number): number {
  return (
    (0.7 * wear + 1.3 * wear ** 2 + Math.max(0, wear - 1) * 8) * tuning.wearCost
  );
}

/** Wetter than this, intermediates beat slicks. */
export const SLICKS_LIMIT = 0.185;
/** Wetter than this, wets beat intermediates. */
export const INTERMEDIATE_LIMIT = 0.75;

export function bestCompoundClass(
  wetness: number,
): "dry" | "intermediate" | "wet" {
  if (wetness < SLICKS_LIMIT) return "dry";
  return wetness < INTERMEDIATE_LIMIT ? "intermediate" : "wet";
}

export function suits(compound: Compound, wetness: number): boolean {
  const best = bestCompoundClass(wetness);
  return best === "dry" ? isDry(compound) : best === compound;
}
