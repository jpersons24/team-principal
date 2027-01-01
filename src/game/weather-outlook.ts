import { expectedWetStints } from "../sim/race.ts";
import type { RaceSetup, RaceState } from "../sim/race-types.ts";
import {
  chanceUnseen,
  rainAhead,
  rainStops,
  readTrack,
  type RainAhead,
} from "../sim/forecast.ts";
import {
  bestCompoundClass,
  INTERMEDIATE_LIMIT,
  SLICKS_LIMIT,
} from "../sim/tires.ts";
import {
  chanceOfRainLater,
  createWeather,
  nextWetness,
  rainNow,
} from "../sim/weather.ts";

export type Sky = "No rain" | "Light rain" | "Rain" | "Heavy rain";

export function skyFor(rain: number): Sky {
  if (rain === 0) return "No rain";
  if (rain < 0.5) return "Light rain";
  return rain < 0.75 ? "Rain" : "Heavy rain";
}

export type TrackTires = "wet" | "intermediate" | "slicks";

export interface TrackPhase {
  /** The tires it calls for. */
  tires: TrackTires;
  /** Laps on which it may already call for these instead. */
  orTires?: TrackTires;
  endLap: number;
}

/** A part of the race with the same sky, as the forecast has it. */
export interface SkyPhase {
  sky: Sky;
  /** Percent, for rain that may not come. Null if there is no such doubt. */
  chance: number | null;
  /** Laps on which the rain could start or stop. Nobody knows which one. */
  edge?: "starts" | "stops";
  endLap: number;
}

export interface Forecast {
  skies: SkyPhase[];
  /** The track over the race if it all happens as forecast. */
  track: TrackPhase[];
}

/** Percent. Rain this likely counts when plans are compared. */
const LIKELY = 65;

const tiresFor = (wetness: number): TrackPhase["tires"] => {
  const best = bestCompoundClass(wetness);
  return best === "dry" ? "slicks" : best;
};

/** How wet the track gets if the rain comes as given, up to the flag. */
function trackAhead(
  now: number,
  lap: number,
  laps: number,
  rainOn: (lap: number) => number,
): number[] {
  const wetness = Array<number>(lap + 1).fill(now);
  for (let n = lap + 1; n <= laps; n++) {
    wetness[n] = nextWetness(wetness[n - 1], rainOn(n));
  }
  return wetness;
}

const phasesOf = (wetness: number[]): TrackPhase[] => {
  const phases: TrackPhase[] = [];
  for (let lap = 1; lap < wetness.length; lap++) {
    const tires = tiresFor(wetness[lap]);
    const last = phases.at(-1);
    if (last?.tires === tires) last.endLap = lap;
    else phases.push({ tires, endLap: lap });
  }
  return phases;
};

/** How many laps out a change of the track can be, this far ahead. */
const doubtAt = (away: number) => 1 + Math.round(Math.max(0, away) * 0.15);

/** The same phases, with laps of doubt around every change. */
export function soften(phases: TrackPhase[], now: number): TrackPhase[] {
  const laps = phases.at(-1)!.endLap;
  const byLap = Array<Omit<TrackPhase, "endLap">>(laps + 1);
  let from = 1;
  for (const { tires, endLap } of phases) {
    byLap.fill({ tires }, from, endLap + 1);
    from = endLap + 1;
  }
  phases.slice(0, -1).forEach(({ tires, endLap }, i) => {
    const doubt = doubtAt(endLap - now);
    const orTires = phases[i + 1].tires;
    const first = Math.max(1, endLap - doubt + 1);
    byLap.fill({ tires, orTires }, first, Math.min(laps, endLap + doubt) + 1);
  });
  const soft: TrackPhase[] = [];
  for (let lap = 1; lap <= laps; lap++) {
    const { tires, orTires } = byLap[lap];
    const last = soft.at(-1);
    if (last && last.tires === tires && last.orTires === orTires) {
      last.endLap = lap;
    } else {
      soft.push({ ...byLap[lap], endLap: lap });
    }
  }
  return soft;
}

/** Adds a part of the race, or makes the last one longer if it is the same. */
function addSky(skies: SkyPhase[], next: SkyPhase): void {
  const last = skies.at(-1);
  if (next.endLap <= (last?.endLap ?? 0)) return;
  if (
    last &&
    last.sky === next.sky &&
    last.chance === next.chance &&
    last.edge === next.edge
  ) {
    last.endLap = next.endLap;
  } else {
    skies.push(next);
  }
}

/** Dry until the rain that may come, and dry again after it. */
function addRest(skies: SkyPhase[], ahead: RainAhead | null, laps: number) {
  const dryUntil = (endLap: number) =>
    addSky(skies, { sky: "No rain", chance: null, endLap });
  if (ahead) {
    const { from, latest, to, rain, chance } = ahead;
    const sky = skyFor(rain);
    dryUntil(from - 1);
    addSky(skies, { sky, chance, edge: "starts", endLap: latest });
    addSky(skies, { sky, chance, endLap: to });
  }
  dryUntil(laps);
}

/** Rain that is falling, until some lap in a window. */
function addRainStop(
  skies: SkyPhase[],
  sky: Sky,
  { from, latest }: { from: number; latest: number },
): void {
  addSky(skies, { sky, chance: null, endLap: from - 1 });
  addSky(skies, { sky, chance: null, edge: "stops", endLap: latest });
}

interface Expected extends Forecast {
  /**
   * How wet the player's crew takes the track to be on each lap, counting only
   * rain that is likely to come.
   */
  wetness: number[];
}

const playersEntry = ({ entries, playerDriverIds }: RaceSetup) =>
  entries.find((e) => playerDriverIds?.includes(e.driver.id)) ?? entries[0];

/** The forecast during a race, after the given lap. */
export function raceForecast(state: RaceState): Expected {
  const { setup, weather, lap } = state;
  const { laps } = setup.track;
  const falling = rainNow(weather[lap]);
  const ahead = rainAhead(setup, weather, lap);
  const skies: SkyPhase[] = [];
  // Rain that comes and goes in strength is one shower on the timeline.
  const past = weather.slice(1, lap + 1).filter((w) => w.rain > 0);
  const average = past.reduce((sum, w) => sum + w.rain, 0) / past.length;
  for (let n = 1; n <= lap; n++) {
    const sky = weather[n].rain > 0 ? skyFor(average) : "No rain";
    addSky(skies, { sky, chance: null, endLap: n });
  }
  let until = 0;
  if (falling > 0) {
    const guess = weather[0].rain > 0 ? weatherOutlook(setup).rainUntil : null;
    const stop = rainStops(setup, weather, lap, guess);
    until = Math.round((stop.from + stop.latest) / 2);
    addRainStop(skies, skyFor(falling), stop);
  }
  addRest(skies, ahead, laps);

  const entry = playersEntry(setup);
  const seen = weather
    .slice(0, lap + 1)
    .map((_, n) => readTrack(state, entry, n));
  const wetness = (counted: RainAhead | null) => [
    ...seen,
    ...trackAhead(seen[lap], lap, laps, (n) => {
      if (n <= until) return falling;
      return counted && n >= startOf(counted) && n <= counted.to
        ? counted.rain
        : 0;
    }).slice(lap + 1),
  ];
  return {
    skies,
    track: soften(phasesOf(wetness(ahead)), lap),
    wetness: wetness(ahead && ahead.chance >= LIKELY ? ahead : null),
  };
}

/** The middle of the laps on which rain may start. */
const startOf = ({ from, latest }: RainAhead) =>
  Math.round((from + latest) / 2);

export interface WeatherOutlook extends Forecast {
  /** The sky at the start. */
  sky: Sky;
  /** The last lap of rain, as the strategist expects it. 0 if it is not raining. */
  rainUntil: number;
  /** Percent. Null if the track is wet, as it will not rain again. */
  chanceOfRain: number | null;
  /** The state of the track over the race. */
  phases: TrackPhase[];
  /** How wet the track should be on each lap, with index 0 as the grid. */
  wetness: number[];
}

/**
 * What the player's strategist expects before the race. The phases are what the
 * plans are made for, so they leave out rain that may still come. The skies and
 * the track include it.
 */
export function weatherOutlook(setup: RaceSetup): WeatherOutlook {
  const { seed, track } = setup;
  const weather = createWeather(seed, track);
  const [{ rain, wetness }] = weather;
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
  const ahead = wetUntil > 0 ? null : rainAhead(setup, weather, 0);
  const skies: SkyPhase[] = [];
  if (rainUntil === track.laps) {
    addSky(skies, { sky: skyFor(rain), chance: null, endLap: rainUntil });
  } else if (rainUntil > 0) {
    const doubt = doubtAt(rainUntil);
    addRainStop(skies, skyFor(rain), {
      from: Math.max(1, rainUntil - doubt),
      latest: Math.min(track.laps, rainUntil + doubt),
    });
  }
  addRest(skies, ahead, track.laps);
  const wetLaps = trackAhead(0, 0, track.laps, (n) =>
    ahead && n >= startOf(ahead) && n <= ahead.to ? ahead.rain : 0,
  );
  return {
    sky: skyFor(rain),
    rainUntil,
    skies,
    track: soften(ahead ? phasesOf(wetLaps) : phases, 0),
    chanceOfRain:
      wetUntil > 0
        ? null
        : (ahead?.chance ?? chanceUnseen(chanceOfRainLater(track))),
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
