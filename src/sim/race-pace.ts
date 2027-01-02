import { tuning } from "./tuning.ts";
import type { Driver, RaceEntry, Track } from "./types.ts";

export const isLow = (morale: number) => morale < 40;

/** Seconds per lap this car and driver lose to a perfect pair. */
export function paceDeficit(
  entry: Pick<RaceEntry, "car" | "raceEngineer" | "morale"> & {
    driver: Pick<Driver, "ratings">;
  },
  track: Track,
  wetness: number,
): number {
  const { aero, engine } = entry.car;
  const car = track.aeroWeight * aero + (1 - track.aeroWeight) * engine;
  const morale = entry.morale >= 70 ? -0.04 : isLow(entry.morale) ? 0.12 : 0;
  return (
    (track.baseLap / 90) *
      ((100 - car) * tuning.carPace +
        (100 - entry.driver.ratings.pace) * tuning.driverPace +
        (100 - entry.raceEngineer) * 0.003) +
    (100 - entry.driver.ratings.wetWeather) * 0.04 * wetness +
    morale
  );
}

/**
 * The chance to pass in one lap for a car that is this many seconds quicker.
 * Each point of racecraft one driver has over the other shifts it by 1%.
 */
export const passChance = (
  track: Track,
  advantage: number,
  racecraft = 0,
): number =>
  track.overtaking *
  Math.min(1.4, 0.2 + advantage * 0.6) *
  Math.max(0.5, Math.min(1.5, 1 + racecraft * 0.01));

/** The chance that a failed attempt to pass ends in contact. */
export const contactChance = (racecraft: number): number =>
  (0.002 + (100 - racecraft) * 0.0001) * tuning.contact;
