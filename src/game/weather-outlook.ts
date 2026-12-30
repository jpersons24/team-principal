import { expectedWetStints } from "../sim/race.ts";
import type { RaceSetup } from "../sim/race-types.ts";
import { INTERMEDIATE_LIMIT, SLICKS_LIMIT } from "../sim/tires.ts";
import { chanceOfRainLater, createWeather } from "../sim/weather.ts";

export type Sky = "No rain" | "Light rain" | "Rain" | "Heavy rain";

export function skyFor(rain: number): Sky {
  if (rain === 0) return "No rain";
  if (rain < 0.5) return "Light rain";
  return rain < 0.75 ? "Rain" : "Heavy rain";
}

export interface TrackPhase {
  /** The tires it calls for. */
  tires: "wet" | "intermediate" | "slicks";
  endLap: number;
}

export interface WeatherOutlook {
  /** The sky at the start. */
  sky: Sky;
  /** The last lap of rain, as the strategist expects it. 0 if it is not raining. */
  rainUntil: number;
  /** Percent. Null if it has already been wet, as it will not rain again. */
  chanceOfRain: number | null;
  /** The state of the track over the race. */
  phases: TrackPhase[];
  /** How wet the track should be on each lap, with index 0 as the grid. */
  wetness: number[];
}

/**
 * What the player's strategist expects before the race. It is the same forecast
 * the plans are made with, so it can be off, and it knows nothing of new rain.
 */
export function weatherOutlook(setup: RaceSetup): WeatherOutlook {
  const { seed, track } = setup;
  const [{ rain, wetness }] = createWeather(seed, track);
  const phases = expectedWetStints(setup).map(
    ({ compound, endLap }): TrackPhase => ({
      tires: compound === "wet" ? "wet" : "intermediate",
      endLap,
    }),
  );
  const wetUntil = phases.at(-1)?.endLap ?? 0;

  let rainUntil = 0;
  if (rain > 0) {
    // Work back from the first change of tires to when the rain must stop.
    const { tires, endLap } = phases[0];
    const limit = tires === "wet" ? INTERMEDIATE_LIMIT : SLICKS_LIMIT;
    const drying = Math.floor((wetness - limit) / 0.05) + 1;
    rainUntil =
      endLap === track.laps ? track.laps : Math.max(1, endLap + 1 - drying);
  }
  if (wetUntil < track.laps) {
    phases.push({ tires: "slicks", endLap: track.laps });
  }
  return {
    sky: skyFor(rain),
    rainUntil,
    chanceOfRain:
      wetUntil > 0 ? null : Math.round(chanceOfRainLater(track) * 100),
    phases,
    wetness: expectedWetness(wetness, rainUntil, phases, track.laps),
  };
}

/** Wet while it rains, then drying at a pace that fits the phases. */
function expectedWetness(
  start: number,
  rainUntil: number,
  phases: TrackPhase[],
  laps: number,
): number[] {
  const points = [
    { lap: rainUntil, wetness: start },
    ...phases
      .filter((p) => p.tires !== "slicks" && p.endLap < laps)
      .map((p) => ({
        lap: p.endLap + 0.5,
        wetness: p.tires === "wet" ? INTERMEDIATE_LIMIT : SLICKS_LIMIT,
      })),
  ];
  return Array.from({ length: laps + 1 }, (_, lap) => {
    const i = points.findLastIndex((p) => p.lap <= lap);
    if (i < 0) return start;
    const [from, to] = [points[i], points[i + 1]];
    if (!to) return Math.max(0, from.wetness - (lap - from.lap) * 0.05);
    const share = (lap - from.lap) / (to.lap - from.lap);
    return from.wetness + (to.wetness - from.wetness) * share;
  });
}
