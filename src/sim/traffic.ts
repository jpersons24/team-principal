import type { RaceCar, RaceState } from "./race-types.ts";
import { paceDeficit, passChance } from "./race-pace.ts";
import { compoundPenalty, wearPenalty, wearPerLap } from "./tires.ts";
import type { Compound, Track } from "./types.ts";

// What a car runs into when it leaves the pits. It goes by what the pit wall can
// see: where the others are, how quick they are and how old their tires look. It
// knows nothing about when a rival is going to stop.

/** Stops further off than this many laps are too far away to call. */
export const TRAFFIC_LAPS = 5;
/** Laps after the stop that are looked at. By then others stop as well. */
const LOOK_AHEAD = 6;
/** Seconds between a car and the one that holds it up. */
const HELD_UP = 0.55;
/** What a stop takes on top of the pit lane. */
export const STOP_TIME = 2.8;

/**
 * Seconds a stop usually costs on top of the pit lane, stuck behind slower cars
 * on the way back. Measured over simulated races: the harder it is to pass, the
 * more.
 */
export const usualTraffic = (track: Track) =>
  Math.max(1, 9 - 10 * track.overtaking);

/** Half of what is feared, as many of those in the way soon stop as well. */
const LIKELY = 0.5;
/** What that comes to for the average stop. */
const AVERAGE_LOST = 1.1;

/** The usual cost of traffic, more or less what is special about this stop. */
export const compareTraffic = (track: Track, { lost }: Rejoin): number =>
  Math.max(0, usualTraffic(track) + lost * LIKELY - AVERAGE_LOST);

export interface Rejoin {
  /** Seconds lost to slower cars in the laps after the stop. */
  lost: number;
  position: number;
  /** The car right ahead, and how far. */
  ahead: { car: RaceCar; gap: number } | null;
}

/** When a car starts its next lap, which should take that many seconds. */
type StartAt = (car: RaceCar, nextLap: number) => number;

/** Runs one car on from where it is, a lap at a time, with nobody in the way. */
function projector(
  state: RaceState,
  car: RaceCar,
  wetness: number,
  startAt: StartAt = () => car.totalTime,
) {
  const { track } = state.setup;
  const scale = track.baseLap / 90;
  const base = paceDeficit(car.entry, track, wetness) + car.form + car.damage;
  let { compound, tireWear: wear } = car;
  const nextLap = () =>
    base +
    scale * (compoundPenalty(compound, wetness) + wearPenalty(wear)) +
    track.baseLap;
  let time = startAt(car, nextLap());
  return {
    time: () => time,
    lap() {
      const lap = nextLap();
      wear += wearPerLap(compound, track, car.entry, "hold", wetness);
      time += lap;
      return lap;
    },
    stop(tires: Compound, seconds: number) {
      compound = tires;
      wear = 0;
      time += seconds;
    },
    hold(until: number) {
      time = until;
    },
  };
}

/**
 * Where a car comes out if it stops at the end of a lap, and what the cars it
 * finds there cost it. `done` is the number of laps the race has run. Pass
 * `startAt` to go by newer times than those at the end of that lap.
 */
export function rejoinAfter(
  state: RaceState,
  car: RaceCar,
  done: number,
  lap: number,
  tires: Compound,
  pitLoss = state.setup.track.pitLoss,
  startAt?: StartAt,
): Rejoin {
  const { track } = state.setup;
  const { wetness } = state.weather[done];
  const own = projector(state, car, wetness, startAt);
  const others = state.order
    .filter((other) => other !== car)
    .map((other) => ({
      car: other,
      run: projector(state, other, wetness, startAt),
      passed: 0,
    }));
  for (let n = done; n < lap; n++) {
    own.lap();
    for (const { run } of others) run.lap();
  }
  own.stop(tires, pitLoss + STOP_TIME);

  const inFront = others
    .filter(({ run }) => run.time() < own.time())
    .sort((a, b) => b.run.time() - a.run.time());
  const position = inFront.length + 1;
  const [next] = inFront;
  const ahead = next
    ? { car: next.car, gap: own.time() - next.run.time() }
    : null;

  let lost = 0;
  for (let n = 0; n < Math.min(LOOK_AHEAD, track.laps - lap); n++) {
    const lapTime = own.lap();
    const laps = inFront.map(({ run }) => run.lap());
    for (const [i, rival] of inFront.entries()) {
      if (rival.passed >= 1 || own.time() >= rival.run.time()) continue;
      // Each try adds up, so an even chance takes two laps.
      rival.passed += passChance(track, laps[i] - lapTime);
      if (rival.passed >= 1) continue;
      const held = rival.run.time() + HELD_UP;
      lost += held - own.time();
      own.hold(held);
      break;
    }
  }
  return { lost, position, ahead };
}
