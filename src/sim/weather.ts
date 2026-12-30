import { rngFor } from "./rng.ts";
import type { Track } from "./types.ts";

export interface LapWeather {
  /** 0 is no rain, 1 is a downpour. */
  rain: number;
  /** 0 is a dry track, 1 is standing water. */
  wetness: number;
}

/** The chance that a race with a dry start sees rain after all. */
export function chanceOfRainLater({ laps, rainChance }: Track): number {
  // Rain is equally likely to start on any lap from 12 before the race.
  const byTheStart = (rainChance * 13) / (laps + 10);
  return (rainChance - byTheStart) / (1 - byTheStart);
}

/** How wet the track is a lap later, if it rains this hard. */
export function nextWetness(wetness: number, rain: number): number {
  return rain > wetness
    ? wetness + (rain - wetness) * 0.3
    : Math.max(rain, wetness - 0.05);
}

/** Weather for every lap, with index 0 as the grid. */
export function createWeather(seed: number, track: Track): LapWeather[] {
  const rng = rngFor(seed, 1);
  const rainy = rng() < track.rainChance;
  const start = Math.floor(rng() * (track.laps + 10)) - 12;
  const length = Math.floor(6 + rng() * track.laps * 0.6);
  const intensity = 0.25 + rng() * 0.75;

  let wetness = rainy && start <= 0 ? intensity : 0;
  return Array.from({ length: track.laps + 1 }, (_, lap) => {
    const raining = rainy && lap >= start && lap < start + length;
    const rain = raining ? intensity : 0;
    if (lap > 0) wetness = nextWetness(wetness, rain);
    return { rain, wetness };
  });
}
