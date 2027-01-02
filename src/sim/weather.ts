import { gaussian, rngFor } from "./rng.ts";
import type { Track } from "./types.ts";

export interface LapWeather {
  /** 0 is no rain, 1 is a downpour. The average over the lap. */
  rain: number;
  /** 0 is a dry track, 1 is standing water. */
  wetness: number;
  /** Rain that starts or stops partway: how far into the lap, and what follows. */
  change?: { at: number; rain: number };
}

/** The chance that a race with a dry start sees rain after all. */
export function chanceOfRainLater({ laps, rainChance }: Track): number {
  // Rain is equally likely to start on any lap from 12 before the race.
  const byTheStart = (rainChance * 13) / (laps + 10);
  return (rainChance - byTheStart) / (1 - byTheStart);
}

/** How fast a track gets wet and dries on average. No two days are the same. */
const SOAKS = 0.3;
const DRIES = 0.05;

/** How wet the track is a lap later, if it rains this hard. */
export function nextWetness(
  wetness: number,
  rain: number,
  soaks = SOAKS,
  dries = DRIES,
): number {
  return rain > wetness
    ? wetness + (rain - wetness) * soaks
    : Math.max(rain, wetness - dries);
}

/** The rain that is falling as a lap ends. */
export const rainNow = ({ rain, change }: LapWeather): number =>
  change ? change.rain : rain;

/** The least rain that wets the track from the grid. */
const WET_START = 0.25;

/**
 * Weather for every lap, with index 0 as the grid. Rain starts and stops at any
 * point of a lap, builds up over a few laps and comes and goes in strength. How
 * fast the track soaks and dries differs from race to race and lap to lap. No
 * crew may read ahead in this: they go by the sky and by readTrack.
 */
export function createWeather(seed: number, track: Track): LapWeather[] {
  const rng = rngFor(seed, 1);
  const rainy = rng() < track.rainChance;
  const start = Math.floor(rng() * (track.laps + 10)) - 12;
  const length = Math.floor(6 + rng() * track.laps * 0.6);
  const strength = rng();

  const day = rngFor(seed, 1, 1);
  const [startsAt, stopsAt] = [0.1 + day() * 0.8, 0.1 + day() * 0.8];
  const soaks = 0.2 + day() * 0.2;
  const dries = 0.035 + day() * 0.035;
  const [firstDrops, buildsUp] = [0.3 + day() * 0.5, 1 + day() * 5];

  const wetStart = start <= 0;
  // Showers that come later can be too light to need other tires.
  const least = wetStart ? WET_START : 0.12;
  const intensity = least + strength * (1 - least);
  let drift = 0;
  const falling = Array.from({ length: track.laps + 1 }, (_, lap) => {
    drift = drift * 0.7 + gaussian(day) * 0.12;
    if (!rainy || lap < start || lap >= start + length) return 0;
    const built = wetStart
      ? 1
      : Math.min(1, firstDrops + ((1 - firstDrops) * (lap - start)) / buildsUp);
    return Math.min(1, Math.max(0.08, intensity * built * (1 + drift)));
  });

  let wetness = rainy && wetStart ? intensity : 0;
  return falling.map((rain, lap) => {
    const spread = 0.6 + day() * 0.8;
    if (lap === 0) return { rain, wetness };
    const before = falling[lap - 1];
    const starts = rain > 0 && before === 0;
    const stops = rain === 0 && before > 0;
    const at = starts ? startsAt : stopsAt;
    const average = starts ? rain * (1 - at) : stops ? before * at : rain;
    wetness = nextWetness(wetness, average, soaks, dries * spread);
    return {
      rain: average,
      wetness,
      ...((starts || stops) && { change: { at, rain } }),
    };
  });
}
