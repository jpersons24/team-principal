import { CALENDAR_2026 } from "../data/tracks.ts";
import type {
  DecisionOption,
  PitStopRow,
  RaceCar,
  RaceCommands,
  RaceSetup,
  RaceState,
} from "../sim/race-types.ts";
import { advanceLap, changeStop, createRace, plansFor } from "../sim/race.ts";
import { createEntries, raceSeed } from "../sim/season.ts";
import { ALL_COMPOUNDS, isDry, wearPerLap } from "../sim/tires.ts";
import type {
  Compound,
  Pace,
  PlanStyle,
  RacePlan,
  SaveGame,
} from "../sim/types.ts";

// The simulation works out a whole lap at a time. This plays the laps back
// against a clock, so every car can be placed on the track at any moment.

/** The next race, with everyone's ratings and moods as they are now. */
export function nextRace(save: SaveGame): RaceSetup {
  const team = save.teams.find((t) => t.id === save.playerTeamId)!;
  return {
    seed: raceSeed(save.seed, save.racesCompleted + 1),
    track: CALENDAR_2026[save.racesCompleted],
    entries: createEntries(save.teams, save.drivers).map((entry) => ({
      ...entry,
      morale: save.morale.drivers[entry.driver.id] ?? entry.morale,
    })),
    playerDriverIds: [...team.driverIds],
  };
}

/** The strategist's plans for each of the player's drivers, by driver id. */
export function strategyChoices(
  setup: RaceSetup,
): Record<string, Record<PlanStyle, RacePlan>> {
  return Object.fromEntries(
    setup.playerDriverIds!.map((id) => [
      id,
      plansFor(
        setup,
        setup.entries.findIndex((e) => e.driver.id === id),
      ),
    ]),
  );
}

export interface TireLife {
  compound: Compound;
  /** Laps until worn out when pushing all the way. */
  pushing: number;
  /** Laps until worn out when saving the tires all the way. */
  saving: number;
}

/**
 * How long each tire should last the player's drivers at this track, on the
 * surface it is made for.
 */
export function tireLives({
  track,
  entries,
  playerDriverIds,
}: RaceSetup): TireLife[] {
  const own = entries.filter((e) => playerDriverIds?.includes(e.driver.id));
  return ALL_COMPOUNDS.map((compound) => {
    const wetness = isDry(compound) ? 0 : 0.5;
    const laps = (pace: Pace) =>
      own.map((e) => 1 / wearPerLap(compound, track, e, pace, wetness));
    return {
      compound,
      pushing: Math.floor(Math.min(...laps("push"))),
      saving: Math.floor(Math.max(...laps("save"))),
    };
  });
}

/** One of the strategist's plans, or one the player has edited. */
export type PlanChoice = PlanStyle | RacePlan;

/** One car's trip around the track. */
interface Leg {
  start: number;
  end: number;
  /** Seconds spent in the pits at the end of the lap. */
  pit: number;
  /** Where the car stopped for good, as a share of the lap. */
  stoppedAt: number | null;
}

export interface LiveRace {
  state: RaceState;
  /** Race seconds since the lights went out. */
  clock: number;
  /** When the leader finishes the lap being shown. */
  lapEnd: number;
  /** Laps by driver id, first lap first. */
  legs: Record<string, Leg[]>;
  /** Orders that take effect when the leader starts the next lap. */
  queued: Required<
    Pick<RaceCommands, "pace" | "pit" | "plan" | "decisions">
  > & {
    letPast: string[];
  };
  /** When the winner took the flag. */
  wonAt: number | null;
  /** True once every car is home. */
  over: boolean;
}

const noOrders = (): LiveRace["queued"] => ({
  pace: {},
  pit: {},
  plan: {},
  decisions: {},
  letPast: [],
});

export function startRace(
  setup: RaceSetup,
  chosen: Record<string, PlanChoice>,
): LiveRace {
  const choices = strategyChoices(setup);
  const plans = Object.fromEntries(
    Object.entries(choices).map(([id, options]) => {
      const choice = chosen[id] ?? "balanced";
      return [id, typeof choice === "string" ? options[choice] : choice];
    }),
  );
  const state = createRace({ ...setup, plans });
  const race: LiveRace = {
    state,
    clock: 0,
    lapEnd: 0,
    legs: Object.fromEntries(state.cars.map((c) => [c.entry.driver.id, []])),
    queued: noOrders(),
    wonAt: null,
    over: false,
  };
  startLap(race);
  return race;
}

/** Decisions the race is waiting for. */
export function openDecisions(race: LiveRace) {
  if (race.clock < race.lapEnd) return [];
  return race.state.pending.filter((i) => !race.queued.decisions[i.id]);
}

function startLap(race: LiveRace): void {
  const { state } = race;
  const { track } = state.setup;
  const running = [...state.order];
  const stopsBefore = state.pitStops.length;
  advanceLap(state, race.queued);
  race.queued = noOrders();

  race.lapEnd =
    state.order[0]?.totalTime ??
    Math.max(...running.map((car) => car.totalTime));

  const stops = new Map(
    state.pitStops.slice(stopsBefore).map((s) => [s.driverId, s.stopTime]),
  );
  const safetyCar = state.conditions.at(-1)?.safetyCar ?? false;
  for (const car of running) {
    const { id } = car.entry.driver;
    const legs = race.legs[id];
    const start = legs.at(-1)?.end ?? 0;
    // Retired on the pit wall's orders, so there is no lap to show.
    if (car.totalTime <= start) continue;
    const stopTime = stops.get(id);
    legs.push({
      start,
      end: car.totalTime,
      pit:
        stopTime === undefined
          ? 0
          : track.pitLoss * (safetyCar ? 0.5 : 1) + stopTime,
      stoppedAt: car.retired ? stopPoint(race, car, start) : null,
    });
  }
}

/**
 * How far around the lap a car stops for good. Spread out, so stopped cars are
 * not all parked at one corner, but before the leader ends the lap: that is
 * when the news breaks and the safety car comes out.
 */
function stopPoint(race: LiveRace, car: RaceCar, start: number): number {
  const usual = 0.15 + ((car.index * 0.37) % 1) * 0.6;
  const { baseLap } = race.state.setup.track;
  const latest = (race.lapEnd - start) / baseLap - 0.02;
  return Math.max(0, Math.min(usual, latest));
}

/** The lap on which a car takes the flag: the first it ends after the winner. */
function homeLeg(race: LiveRace, car: RaceCar): number {
  const { wonAt } = race;
  if (wonAt === null) return -1;
  const legs = race.legs[car.entry.driver.id];
  const i = legs.findIndex((leg) => leg.end >= wonAt);
  return i >= 0 && legs[i].stoppedAt === null ? i : -1;
}

/** When a car takes the flag, or null if it never does. */
export function homeAt(race: LiveRace, car: RaceCar): number | null {
  const i = homeLeg(race, car);
  return i < 0 ? null : race.legs[car.entry.driver.id][i].end;
}

/** Moves the clock on. Stops early if a decision is needed or the race ends. */
export function playOn(race: LiveRace, seconds: number): void {
  let left = seconds;
  while (!race.over && openDecisions(race).length === 0) {
    if (race.clock + left < race.lapEnd) {
      race.clock += left;
      return;
    }
    left -= race.lapEnd - race.clock;
    race.clock = race.lapEnd;
    if (race.wonAt !== null) {
      race.over = true;
    } else if (race.state.finished) {
      race.wonAt = race.clock;
      race.lapEnd = Math.max(
        race.clock,
        ...race.state.cars.map((car) => homeAt(race, car) ?? 0),
      );
    } else if (openDecisions(race).length === 0) {
      startLap(race);
    }
  }
}

export interface Place {
  /** Laps covered, so 3.5 is halfway around lap 4. Below 0 on the grid. */
  distance: number;
  status: "racing" | "pits" | "stopped" | "gone" | "home";
}

/** Cars reach the pits this far around the lap. */
const PIT_ENTRY = 0.96;
const GRID_SLOT = 0.0022;

export function placeOf(race: LiveRace, car: RaceCar): Place {
  const { clock } = race;
  const legs = race.legs[car.entry.driver.id];
  const home = homeLeg(race, car);
  if (home >= 0 && clock >= legs[home].end) {
    return { distance: home + 1, status: "home" };
  }
  // Cars far behind can still be on an earlier lap than the leader.
  let i = legs.length - 1;
  while (i > 0 && legs[i].start > clock) i--;
  const leg = legs[i];
  const time = clock - leg.start;

  if (leg.stoppedAt !== null) {
    const share = time / race.state.setup.track.baseLap;
    if (share < leg.stoppedAt) return { distance: i + share, status: "racing" };
    return {
      distance: i + leg.stoppedAt,
      status: clock < leg.end ? "stopped" : "gone",
    };
  }
  // Retired on the pit wall's orders, at the end of a lap.
  if (clock >= leg.end && car.retired) {
    return { distance: i + 1, status: "gone" };
  }

  const length = leg.end - leg.start;
  const driving = length - leg.pit;
  if (leg.pit > 0 && time > driving) {
    const share = Math.min(1, (time - driving) / leg.pit);
    return {
      distance: i + PIT_ENTRY + (1 - PIT_ENTRY) * share,
      status: "pits",
    };
  }
  const share = Math.min(1, time / driving) * (leg.pit > 0 ? PIT_ENTRY : 1);
  const slot = i === 0 ? car.grid * GRID_SLOT * (1 - share) : 0;
  return { distance: i + share - slot, status: "racing" };
}

/** When a car was at a point on the road, for the gaps between cars. */
export function timeAt(
  race: LiveRace,
  car: RaceCar,
  distance: number,
): number | null {
  const lap = Math.max(0, Math.floor(distance));
  const leg = race.legs[car.entry.driver.id][lap];
  if (!leg) return null;
  const share = Math.max(0, distance - lap);
  const driving = leg.end - leg.start - leg.pit;
  if (leg.pit === 0) return leg.start + driving * share;
  return share <= PIT_ENTRY
    ? leg.start + (driving * share) / PIT_ENTRY
    : leg.start + driving + (leg.pit * (share - PIT_ENTRY)) / (1 - PIT_ENTRY);
}

/** True once a car has been seen to finish a lap, or to stop during it. */
export function hasShown(
  race: LiveRace,
  driverId: string,
  lap: number,
): boolean {
  const leg = race.legs[driverId][lap - 1];
  if (!leg) return true;
  const { baseLap } = race.state.setup.track;
  const end =
    leg.stoppedAt === null ? leg.end : leg.start + leg.stoppedAt * baseLap;
  return race.clock >= end;
}

/** The last lap the leader has finished. Anything later is still a secret. */
export const lapsDone = ({ state, clock, lapEnd, wonAt }: LiveRace) =>
  wonAt !== null || clock >= lapEnd ? state.lap : state.lap - 1;

// Orders from the pit wall

/** Changing tires on the final lap is not allowed, so the last call is early. */
export const canCallIn = ({ state }: LiveRace) =>
  state.lap <= state.setup.track.laps - 2;

export function setPace(race: LiveRace, driverId: string, pace: Pace): void {
  race.queued.pace[driverId] = pace;
}

export interface RecentStop {
  stop: PitStopRow;
  status: "coming" | "under way" | "done";
  /** The stop can still be for other tires. */
  canChange: boolean;
  /** The stop was in the plan, not forced by the race or called by the player. */
  planned: boolean;
}

/** A stop on this lap or the last one, so another so soon may be a mistake. */
export function recentStop(
  { state, legs, clock }: LiveRace,
  driverId: string,
): RecentStop | null {
  const stop = state.pitStops.findLast((s) => s.driverId === driverId);
  if (!stop || state.lap - stop.lap > 1) return null;
  const { end, pit } = legs[driverId][stop.lap - 1];
  const status =
    clock < end - pit ? "coming" : clock < end ? "under way" : "done";
  return {
    stop,
    status,
    canChange: status === "coming" && stop.lap === state.lap,
    planned: !state.replans.some(
      (r) => r.driverId === driverId && r.lap === stop.lap,
    ),
  };
}

/** Calls a driver in, or changes the tires of a stop that is about to happen. */
export function callIn(
  race: LiveRace,
  driverId: string,
  tires: Compound | null,
): void {
  if (tires && recentStop(race, driverId)?.canChange) {
    const car = race.state.cars.find((c) => c.entry.driver.id === driverId)!;
    changeStop(race.state, car, tires);
    return;
  }
  if (tires && canCallIn(race)) race.queued.pit[driverId] = tires;
  else delete race.queued.pit[driverId];
}

/** Asks for a new plan of another style. Picking the current one calls it off. */
export function switchPlan(
  race: LiveRace,
  driverId: string,
  style: PlanStyle,
): void {
  const car = race.state.cars.find((c) => c.entry.driver.id === driverId)!;
  const { plan } = car;
  const current = plan.custom ? race.queued.plan[driverId] : plan.style;
  if (current === style) delete race.queued.plan[driverId];
  else race.queued.plan[driverId] = style;
}

/** Tells a driver to let the teammate right behind them through. */
export function letPast(race: LiveRace, driverId: string, on: boolean): void {
  race.queued.letPast = on ? [driverId] : [];
}

export function answer(
  race: LiveRace,
  incidentId: number,
  option: DecisionOption,
): void {
  race.queued.decisions[incidentId] = option;
}
