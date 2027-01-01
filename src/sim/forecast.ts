import type { ConditionsRow, RaceSetup, RaceState } from "./race-types.ts";
import { gaussian, rngFor } from "./rng.ts";
import type { RaceEntry } from "./types.ts";
import {
  chanceOfRainLater,
  nextWetness,
  rainNow,
  type LapWeather,
} from "./weather.ts";

// What the crews can tell about the weather and the track. The real weather is
// worked out ahead, but nobody gets to see it: every choice, by the player's
// strategist and by the rivals, goes by the judgment in here.

// How wet the track is

/** Laps over which a crew's misjudgment turns into another. */
const SAME_VIEW = 4;
/** How far off a crew is once it can compare lap times on both kinds of tires. */
const WITH_PROOF = 0.45;

/** How far a crew's view of a wet track usually is from the truth. */
export const usualError = ({ strategist }: RaceEntry, mixed = false): number =>
  (0.03 + (100 - strategist) * 0.0009) * (mixed ? WITH_PROOF : 1);

/** Both cars of a team share one view. */
function misjudged(
  { seed, entries }: RaceSetup,
  entry: RaceEntry,
  lap: number,
): number {
  const team = entries.findIndex((e) => e.teamId === entry.teamId);
  const view = (n: number) => gaussian(rngFor(seed, 310, team, n));
  const from = Math.floor(lap / SAME_VIEW);
  const share = lap / SAME_VIEW - from;
  return view(from) * (1 - share) + view(from + 1) * share;
}

/**
 * How wet a crew takes the track to be at the end of a lap. Only a bone-dry
 * track is beyond doubt. It gets easier once cars on slicks and on rain tires
 * are out together, as then the lap times tell.
 */
export function readTrack(
  {
    setup,
    weather,
    conditions,
  }: Pick<RaceState, "setup" | "weather" | "conditions">,
  entry: RaceEntry,
  lap: number,
): number {
  const { wetness } = weather[lap];
  if (wetness === 0 || lap === 0) return wetness;
  const latest: ConditionsRow | undefined =
    conditions[Math.min(lap, conditions.length) - 1];
  const error = usualError(entry, latest?.mixed);
  // The first drops and the last damp patches are hard to miss.
  const doubt = Math.min(1, 0.3 + wetness * 4);
  const view = wetness + misjudged(setup, entry, lap) * error * doubt;
  return Math.min(1, Math.max(0.01, view));
}

/** How wet a crew expects the track to be on a later lap, if the sky stays. */
export function expectTrack(
  state: RaceState,
  entry: RaceEntry,
  lap: number,
): number {
  let wetness = readTrack(state, entry, state.lap);
  const rain = rainNow(state.weather[state.lap]);
  for (let n = state.lap; n < lap; n++) wetness = nextWetness(wetness, rain);
  return wetness;
}

/**
 * The race as the next lap begins, with the weather of that lap as anyone would
 * guess it: like the last one. For choices made before it has been run.
 */
export function guessNextLap(state: RaceState): RaceState {
  const { lap, weather } = state;
  const rain = rainNow(weather[lap]);
  const wetness = nextWetness(weather[lap].wetness, rain);
  return {
    ...state,
    lap: lap + 1,
    weather: weather.with(lap + 1, { rain, wetness }),
  };
}

// When the rain comes and goes

/** Rain that may come, as the forecast has it. */
export interface RainAhead {
  /** It should start somewhere between these laps. */
  from: number;
  latest: number;
  /** About the last lap of it. */
  to: number;
  rain: number;
  /** Percent. */
  chance: number;
}

/** Real rain that the forecast sees from the start of the race. */
const SEEN_EARLY = 0.85;
/** Dry races with rain in the forecast. */
const FALSE_ALARMS = 0.25;
/** The same once the rain should be close. The radar is good, not perfect. */
const SEEN_CLOSE = 0.95;
const FALSE_ALARMS_CLOSE = 0.08;

const percent = (before: number, ifReal: number, ifNot: number) => {
  const real = before * ifReal;
  return Math.round((real / (real + (1 - before) * ifNot)) * 100);
};

/** The chance of rain in a dry race with nothing in the forecast. */
export const chanceUnseen = (before: number): number =>
  percent(before, 1 - SEEN_EARLY, 1 - FALSE_ALARMS);

/** How far out the forecast can be about something this many laps away. */
const spreadAt = (away: number) => 1.5 + Math.max(0, away) * 0.15;

/**
 * Rain that has yet to start, as seen after a lap. Real rain and false alarms
 * look just the same. The window gets narrower as it comes closer, but never
 * says on which lap it starts.
 */
export function rainAhead(
  { seed, track }: RaceSetup,
  weather: LapWeather[],
  lap: number,
): RainAhead | null {
  const { laps } = track;
  if (lap >= laps - 1) return null;
  const rng = rngFor(seed, 300);
  const [seen, start, length, hard] = [rng(), rng(), rng(), rng()];
  const [early, long, wet] = [gaussian(rng), gaussian(rng), gaussian(rng)];
  const [radar, lingers] = [5 + rng() * 5, Math.floor(rng() * 4)];

  const first = weather.findIndex((w) => w.rain > 0);
  const real = first >= 0;
  if (real && first <= lap) return null;
  const due = real ? first : 1 + Math.floor(start * (laps - 2));
  const close = due - lap <= radar;
  const limit = real
    ? close
      ? SEEN_CLOSE
      : SEEN_EARLY
    : close
      ? FALSE_ALARMS_CLOSE
      : FALSE_ALARMS;
  if (seen > limit || (!real && lap > due + lingers)) return null;

  const before = chanceOfRainLater(track);
  const chance = close
    ? percent(before, SEEN_CLOSE, FALSE_ALARMS_CLOSE)
    : percent(before, SEEN_EARLY, FALSE_ALARMS);

  const view = gaussian(rngFor(seed, 301, Math.floor(lap / 3)));
  const middle = due + early * spreadAt(due - lap) * 0.8 + view * 0.8;
  const half = spreadAt(middle - lap);
  const from = Math.min(laps - 1, Math.max(lap + 1, Math.round(middle - half)));
  const latest = Math.min(laps, Math.max(from + 2, Math.round(middle + half)));
  const until = real
    ? lastLapOfRain(seed, weather)
    : due + 6 + length * laps * 0.6;
  const to = Math.round(until + long * spreadAt(until - lap));
  return {
    from,
    latest,
    to: Math.min(laps, Math.max(latest + 1, to)),
    rain: Math.min(
      1,
      Math.max(
        0.15,
        (real ? heaviest(weather) : 0.2 + hard * 0.7) + wet * 0.12,
      ),
    ),
    chance,
  };
}

const heaviest = (weather: LapWeather[]) =>
  Math.max(...weather.map((w) => w.rain));

/** Rain at the flag would go on for a while, and nobody can tell it is the end. */
function lastLapOfRain(seed: number, weather: LapWeather[]): number {
  const last = weather.findLastIndex((w) => w.rain > 0);
  return last < weather.length - 1 ? last : last + 2 + rngFor(seed, 302)() * 15;
}

/** About when the rain that is falling stops: somewhere between these laps. */
export function rainStops(
  { seed }: RaceSetup,
  weather: LapWeather[],
  lap: number,
  /** What was expected on the grid, which slowly gives way to the truth. */
  guess: number | null,
): { from: number; latest: number } {
  const laps = weather.length - 1;
  const last = lastLapOfRain(seed, weather);
  const rng = rngFor(seed, 303);
  const [off, view] = [
    gaussian(rng),
    gaussian(rngFor(seed, 304, Math.floor(lap / 3))),
  ];
  const known = Math.min(1, lap / Math.max(1, last));
  const middle =
    (guess === null
      ? last + off * spreadAt(last - lap) * 0.8
      : guess + (last - guess) * known) +
    view * 0.8;
  const half = spreadAt(middle - lap);
  const from = Math.min(laps, Math.max(lap + 1, Math.round(middle - half)));
  return {
    from,
    latest: Math.min(laps, Math.max(from + 2, Math.round(middle + half))),
  };
}
