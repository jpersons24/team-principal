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
import type { PlanStyle, RacePlan, Stint } from "../sim/types.ts";
import { asSeen, isUnsettled } from "./conditions.ts";
import {
  carOf,
  comingStop,
  planStart,
  underSafetyCar,
  type LiveRace,
} from "./race-day.ts";
import { TIRE_NAMES } from "./race-messages.ts";
import { raceForecast, type WeatherOutlook } from "./weather-outlook.ts";

// The quickest race there is on paper, for the player to weigh up a plan. It is
// what the numbers say with the usual traffic, not what any one rival will do.

/** Plans further off the pace than this are not worth a mention. */
const TOO_SLOW = 40;

export interface PaceGuide {
  /** The best plan for each number of stops, fastest first. */
  options: { stints: Stint[]; slower: number }[];
  /** Seconds each of the strategist's plans should lose to the fastest. */
  styles: Record<PlanStyle, number>;
}

export function paceGuide(
  setup: RaceSetup,
  driverId: string,
  { wetness }: WeatherOutlook,
  plans: Record<PlanStyle, RacePlan>,
): PaceGuide {
  const { track, entries } = setup;
  const index = entries.findIndex((e) => e.driver.id === driverId);
  const fastest = fastestFromGrid(setup, index, wetness);
  const [best] = fastest;
  const slower = (seconds: number) =>
    Math.max(0, Math.round(seconds - best.seconds));
  const lossOf = ({ stints }: RacePlan) =>
    slower(
      timePlan(track, entries[index], stints, wetness, { lap: 0, wear: 0 }),
    );
  return {
    options: fastest
      .map(({ stints, seconds }) => ({ stints, slower: slower(seconds) }))
      .filter((option) => option.slower <= TOO_SLOW),
    styles: {
      safe: lossOf(plans.safe),
      balanced: lossOf(plans.balanced),
      aggressive: lossOf(plans.aggressive),
    },
  };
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
 * at the first chance. Null once it is too late in the race to stop.
 */
export function nextRejoin(race: LiveRace, driverId: string): Rejoin | null {
  const { state, past } = race;
  const { track } = state.setup;
  const lap = comingStop(race, driverId)?.lap ?? planStart(race, driverId).lap;
  if (lap >= track.laps) return null;
  const before = past.get(lap)?.before ?? state;
  const car = before.cars[carOf(race, driverId).index];
  const cheap = underSafetyCar(race);
  const key = `${lap} ${cheap}`;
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
