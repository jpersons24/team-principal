import type { RaceEntry, Track } from "./types.ts";

export const isLow = (morale: number) => morale < 40;

/** Seconds per lap this car and driver lose to a perfect pair. */
export function paceDeficit(
  entry: RaceEntry,
  track: Track,
  wetness: number,
): number {
  const { aero, engine } = entry.car;
  const car = track.aeroWeight * aero + (1 - track.aeroWeight) * engine;
  const morale = entry.morale >= 70 ? -0.04 : isLow(entry.morale) ? 0.12 : 0;
  return (
    (track.baseLap / 90) *
      ((100 - car) * 0.045 +
        (100 - entry.driver.ratings.pace) * 0.022 +
        (100 - entry.raceEngineer) * 0.003) +
    (100 - entry.driver.ratings.wetWeather) * 0.04 * wetness +
    morale
  );
}

/** The chance to pass in one lap for a car that is this many seconds quicker. */
export const passChance = (track: Track, advantage: number): number =>
  track.overtaking * Math.min(1.4, 0.2 + advantage * 0.6);
