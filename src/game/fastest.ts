import {
  createRace,
  fastestFromGrid,
  fastestFromHere,
  trafficFor,
} from "../sim/race.ts";
import type { RaceCar, RaceSetup } from "../sim/race-types.ts";
import { timePlan, type TimedPlan } from "../sim/strategy.ts";
import { isWorthwhile, possibleRepair } from "../sim/repairs.ts";
import { rejoinAfter } from "../sim/traffic.ts";
import type { Stint } from "../sim/types.ts";
import { asSeen, isUnsettled } from "./conditions.ts";
import {
  carOf,
  comingStop,
  lastLine,
  placeOf,
  planStart,
  timeAtLine,
  underSafetyCar,
  type LiveRace,
} from "./race-day.ts";
import { TIRE_NAMES } from "./race-messages.ts";
import { raceForecast, type WeatherOutlook } from "./weather-outlook.ts";

// The quickest race there is on paper, for the player to weigh up a plan. It is
// what the numbers say with the usual traffic, not what any one rival will do.

/** The most stops a plan can have before the player edits it. */
const MOST_STOPS = 3;

export interface FastPlan {
  stops: number;
  stints: Stint[];
  /** Seconds lost to the fastest one of all. */
  slower: number;
  fastest: boolean;
}

/**
 * The fastest plans with one, two and three stops, in that order. A wet race can
 * have fewer: only the one plan if the track should stay wet to the flag.
 */
export function fastestByStops(
  setup: RaceSetup,
  driverId: string,
  { wetness }: WeatherOutlook,
): FastPlan[] {
  const index = setup.entries.findIndex((e) => e.driver.id === driverId);
  const all = fastestFromGrid(setup, index, wetness).map((plan) => ({
    ...plan,
    stops: plan.stints.length - 1,
  }));
  const usual = all.filter((p) => p.stops >= 1 && p.stops <= MOST_STOPS);
  // They come fastest first.
  const plans = usual.length > 0 ? usual : all.slice(0, 1);
  const [best] = plans;
  return plans
    .map((plan) => ({
      stops: plan.stops,
      stints: plan.stints,
      // A plan that wears its tires out can look quicker, but never is.
      slower: Math.max(0, Math.round(plan.seconds - best.seconds)),
      fastest: plan === best,
    }))
    .sort((a, b) => a.stops - b.stops);
}

const stopCount = (stops: number) =>
  stops === 0 ? "no stops" : stops === 1 ? "1 stop" : `${stops} stops`;

/** What the paddock expects of the rivals, without naming anyone's plan. */
export function rivalStops(setup: RaceSetup): string {
  const rivals = createRace(setup).cars.filter((car) => !car.isPlayer);
  const counts = new Map<number, number>();
  for (const { plan } of rivals) {
    const stops = plan.stints.length - 1;
    counts.set(stops, (counts.get(stops) ?? 0) + 1);
  }
  const [most, next] = [...counts].sort((a, b) => b[1] - a[1]);
  if (!next || most[1] >= rivals.length * 0.6) {
    return `Most rivals are thinking of ${stopCount(most[0])}.`;
  }
  const [few, many] = [most[0], next[0]].sort((a, b) => a - b);
  return `Rivals are split between ${few === 0 ? "none" : few} and ${stopCount(many)}.`;
}

export interface FastestFromHere {
  /** The fastest rest of the race, in words. */
  text: string;
  /** Seconds the driver's own plan should lose to it. */
  slower: number;
  /** Nobody can put a number on it while the track is changing. */
  unsure: boolean;
}

/** Where a stop should put a driver. */
export interface Rejoin {
  position: number;
  /** Nobody is ahead of the leader. */
  behind: { code: string; gap: string } | null;
}

function inWords(stints: Stint[], nextLap: number): string {
  if (stints.length === 1) return "Stay out to the finish.";
  const stops = stints.slice(0, -1).map(({ endLap }, i) => {
    const when = endLap <= nextLap ? "now" : `around lap ${endLap}`;
    return `${when} for ${TIRE_NAMES[stints[i + 1].compound]}`;
  });
  return `Stop ${stops.join(", then ")}.`;
}

/** The view asks several times a second, but the answer only changes by lap. */
interface Known {
  key: string;
  plans: TimedPlan[];
  traffic: ReturnType<typeof trafficFor>;
}
const known = new WeakMap<RaceCar, Known>();

/** Null while a stop the player called is still on its way. */
export function fastestRest(
  race: LiveRace,
  driverId: string,
  plan: Stint[],
): FastestFromHere | null {
  const { lap, before, car } = planStart(race, driverId);
  const { track } = race.state.setup;
  const coming = comingStop(race, driverId);
  if (lap >= track.laps || (coming?.called && coming.lap >= lap)) return null;

  const { wetness } = raceForecast(asSeen(race));
  const saves = underSafetyCar(race) ? track.pitLoss / 2 : 0;
  const key = [lap, car.compound, car.tireWear, saves, wetness].join();
  let found = known.get(car);
  if (found?.key !== key) {
    found = {
      key,
      plans: fastestFromHere(before, car, wetness, saves),
      traffic: trafficFor(before, car, saves),
    };
    known.set(car, found);
  }
  const [best] = found.plans;
  const { traffic } = found;
  const repair = possibleRepair(car.wounds);
  const now = { lap: lap - 1, wear: car.tireWear, traffic, repair };
  const left = plan.filter((stint) => stint.endLap >= lap);
  const own = timePlan(track, car.entry, left, wetness, now, saves);
  return {
    text: inWords(best.stints, lap),
    slower: Math.max(0, Math.round(own - best.seconds)),
    unsure: isUnsettled(race),
  };
}

const rejoins = new WeakMap<RaceCar, { key: string; rejoin: Rejoin }>();

/**
 * Where the driver comes out from the stop that is on its way, or else from one
 * at the first chance. Null once it is too late in the race to stop. It is brought
 * up to date every time the driver passes a line between sectors.
 */
export function nextRejoin(race: LiveRace, driverId: string): Rejoin | null {
  const { state, past } = race;
  const { track } = state.setup;
  const lap = comingStop(race, driverId)?.lap ?? planStart(race, driverId).lap;
  if (lap >= track.laps) return null;
  const before = past.get(lap)?.before ?? state;
  const car = before.cars[carOf(race, driverId).index];
  const cheap = underSafetyCar(race);
  const line = lastLine(placeOf(race, car));
  const key = `${lap} ${cheap} ${line}`;
  const found = rejoins.get(car);
  if (found?.key === key) return found.rejoin;

  const fixing = isWorthwhile(car.wounds, track.laps - lap);
  const { position, ahead } = rejoinAfter(
    before,
    car,
    before.lap,
    lap,
    car.compound,
    track.pitLoss * (cheap ? 0.5 : 1) +
      (fixing ? possibleRepair(car.wounds).seconds : 0),
    // From the last line each car has passed, so nothing is given away.
    (other, nextLap) => {
      const passed = lastLine(
        placeOf(race, carOf(race, other.entry.driver.id)),
      );
      const at = timeAtLine(race, other, passed) ?? other.totalTime;
      return at + (before.lap - passed) * nextLap;
    },
  );
  const rejoin = {
    position,
    behind: ahead && {
      code: ahead.car.entry.driver.code,
      gap: ahead.gap.toFixed(1),
    },
  };
  rejoins.set(car, { key, rejoin });
  return rejoin;
}
