import { expectedWetStints } from "../sim/race.ts";
import type { RaceSetup, RaceState } from "../sim/race-types.ts";
import { gaussian, rngFor } from "../sim/rng.ts";
import {
  bestCompoundClass,
  INTERMEDIATE_LIMIT,
  SLICKS_LIMIT,
} from "../sim/tires.ts";
import {
  chanceOfRainLater,
  createWeather,
  nextWetness,
  type LapWeather,
} from "../sim/weather.ts";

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

/** A part of the race with the same sky, as the forecast has it. */
export interface SkyPhase {
  sky: Sky;
  /** Percent, for rain that may not come. Null if there is no such doubt. */
  chance: number | null;
  endLap: number;
}

export interface Forecast {
  skies: SkyPhase[];
  /** The track over the race if it all happens as forecast. */
  track: TrackPhase[];
}

interface Spell {
  from: number;
  to: number;
  rain: number;
  /** Percent. */
  chance: number;
}

/** Real rain that the forecast sees from the start of the race. */
const SEEN_EARLY = 0.85;
/** Dry races with rain in the forecast. */
const FALSE_ALARMS = 0.25;
/** By this many laps ahead, the rain radar knows if it will really come. */
const RADAR_LAPS = 8;

/** The chance of rain, given that the forecast does or does not show any. */
function chanceGiven(before: number, shown: boolean): number {
  const real = before * (shown ? SEEN_EARLY : 1 - SEEN_EARLY);
  const not = (1 - before) * (shown ? FALSE_ALARMS : 1 - FALSE_ALARMS);
  return Math.round((real / (real + not)) * 100);
}

/**
 * Rain that has yet to start, as the forecast has it. It can be laps off or
 * not come at all, and gets better as the time comes closer.
 */
function rainToCome(
  { seed, track }: RaceSetup,
  weather: LapWeather[],
  lap: number,
): Spell | null {
  const { laps } = track;
  const rng = rngFor(seed, 300);
  const [seen, start, length, hard] = [rng(), rng(), rng(), rng()];
  const [early, long, wet] = [gaussian(rng), gaussian(rng), gaussian(rng)];
  const chance = chanceGiven(chanceOfRainLater(track), true);

  const first = weather.findIndex((w) => w.rain > 0);
  if (first < 0) {
    const from = 1 + Math.floor(start * (laps - 2));
    if (seen > FALSE_ALARMS || from - lap <= RADAR_LAPS) return null;
    const to = Math.min(laps, from + Math.floor(6 + length * laps * 0.6));
    return { from, to, rain: 0.25 + hard * 0.75, chance };
  }
  if (first <= lap) return null;
  const near = first - lap <= RADAR_LAPS;
  if (!near && seen > SEEN_EARLY) return null;
  const last = weather.findLastIndex((w) => w.rain > 0);
  const from = Math.min(
    laps,
    Math.max(lap + 1, Math.round(first + early * 0.12 * (first - lap))),
  );
  const guess = last === laps ? laps : last + long * 0.12 * (last - lap);
  const to = Math.min(laps, Math.max(from + 2, Math.round(guess)));
  const rain = Math.min(1, Math.max(0.2, weather[first].rain + wet * 0.12));
  return { from, to, rain, chance: near ? 90 : chance };
}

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

/** Adds a part of the race, or makes the last one longer if it is the same. */
function addSky(skies: SkyPhase[], next: SkyPhase): void {
  const last = skies.at(-1);
  if (next.endLap <= (last?.endLap ?? 0)) return;
  if (last && last.sky === next.sky && last.chance === next.chance) {
    last.endLap = next.endLap;
  } else {
    skies.push(next);
  }
}

/** Dry until the rain that may come, and dry again after it. */
function addRest(skies: SkyPhase[], spell: Spell | null, laps: number): void {
  const dryUntil = (endLap: number) =>
    addSky(skies, { sky: "No rain", chance: null, endLap });
  if (spell) {
    const { from, to, rain, chance } = spell;
    dryUntil(from - 1);
    addSky(skies, { sky: skyFor(rain), chance, endLap: to });
  }
  dryUntil(laps);
}

interface Expected extends Forecast {
  /** On each lap, counting only rain that is all but sure to come. */
  wetness: number[];
}

/** The forecast during a race, from the lap the leader is on. */
export function raceForecast({ setup, weather, lap }: RaceState): Expected {
  const { laps } = setup.track;
  const now = weather[lap];
  const spell = rainToCome(setup, weather, lap);
  const skies: SkyPhase[] = [];
  for (let n = 1; n <= lap; n++) {
    addSky(skies, { sky: skyFor(weather[n].rain), chance: null, endLap: n });
  }
  let until = 0;
  if (now.rain > 0) {
    // The guess from the grid slowly gives way to the truth.
    const last = weather.findLastIndex((w) => w.rain > 0);
    const guess = weather[0].rain > 0 ? weatherOutlook(setup).rainUntil : last;
    const known = lap / Math.max(1, last);
    until = Math.max(lap + 1, Math.round(guess + (last - guess) * known));
    until = Math.min(laps, until);
    addSky(skies, { sky: skyFor(now.rain), chance: null, endLap: until });
  }
  addRest(skies, spell, laps);

  const wetness = (counted: Spell | null) =>
    trackAhead(now.wetness, lap, laps, (n) => {
      if (n <= until) return now.rain;
      return counted && n >= counted.from && n <= counted.to ? counted.rain : 0;
    });
  const seen = (list: number[]) =>
    list.map((value, n) => (n < lap ? weather[n].wetness : value));
  return {
    skies,
    track: phasesOf(seen(wetness(spell))),
    wetness: seen(wetness(spell && spell.chance >= 80 ? spell : null)),
  };
}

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
  const spell = wetUntil > 0 ? null : rainToCome(setup, weather, 0);
  const skies: SkyPhase[] = [];
  if (rainUntil > 0) {
    addSky(skies, { sky: skyFor(rain), chance: null, endLap: rainUntil });
  }
  addRest(skies, spell, track.laps);
  const wetLaps = trackAhead(0, 0, track.laps, (n) =>
    spell && n >= spell.from && n <= spell.to ? spell.rain : 0,
  );
  return {
    sky: skyFor(rain),
    rainUntil,
    skies,
    track: spell ? phasesOf(wetLaps) : phases,
    chanceOfRain:
      wetUntil > 0
        ? null
        : (spell?.chance ?? chanceGiven(chanceOfRainLater(track), false)),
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
