import { CALENDAR_2026 } from "../data/tracks.ts";
import type {
  DecisionOption,
  Incident,
  PitCall,
  PitStopRow,
  RaceCar,
  RaceCommands,
  RaceSetup,
  RaceState,
} from "../sim/race-types.ts";
import {
  advanceLap,
  copyRace,
  createRace,
  PIT_ENTRY,
  planLeft,
  plansFor,
} from "../sim/race.ts";
import { expectTrack, readTrack } from "../sim/forecast.ts";
import { createEntries, raceSeed, yearSeed } from "../sim/season.ts";
import {
  ALL_COMPOUNDS,
  bestCompoundClass,
  isDry,
  wearPerLap,
} from "../sim/tires.ts";
import type {
  Compound,
  Pace,
  PlanStyle,
  RacePlan,
  SaveGame,
  Stint,
} from "../sim/types.ts";
import { withFacilities } from "./facilities.ts";
import { withMorale } from "./morale.ts";
import { withBond } from "./staff.ts";

// The simulation works out a whole lap at a time. This plays the laps back
// against a clock, so every car can be placed on the track at any moment. An
// order that comes in during a lap goes back to its start and runs it again.
// Luck depends only on the car and the lap, so everything else stays the same.

/** The next race, with everyone's ratings and moods, or null after the last. */
export function nextRace(save: SaveGame): RaceSetup | null {
  if (save.racesCompleted >= CALENDAR_2026.length) return null;
  const team = save.teams.find((t) => t.id === save.playerTeamId)!;
  return {
    seed: raceSeed(yearSeed(save.seed, save.season), save.racesCompleted + 1),
    track: CALENDAR_2026[save.racesCompleted],
    entries: createEntries(save.teams, save.drivers).map((entry) =>
      entry.teamId === team.id
        ? withMorale(
            withFacilities(withBond(entry, save), save.facilities),
            save.morale,
            save.facilities.practice,
          )
        : entry,
    ),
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
  /** Seconds at the end of the lap from the pit entry to the finish line. */
  pit: number;
  /** Where the car stopped for good, as a share of the lap. */
  stoppedAt: number | null;
  /** Points passed on the way at another speed than the rest suggests. */
  bends: { time: number; share: number }[];
}

export type Orders = Required<
  Pick<
    RaceCommands,
    "pace" | "pit" | "plan" | "stints" | "cheapStop" | "decisions" | "letPast"
  >
>;

/** A lap that has been worked out, with all it takes to run it again. */
interface PastLap {
  before: RaceState;
  orders: Orders;
  /** The player's plans as the lap began. */
  planned: Record<string, Stint[]>;
}

export interface LiveRace {
  state: RaceState;
  /** Race seconds since the lights went out. */
  clock: number;
  /** When the leader finishes the lap being shown. */
  lapEnd: number;
  /** Laps by driver id, first lap first. */
  legs: Record<string, Leg[]>;
  /** Orders for the lap after the latest one worked out. */
  queued: Orders;
  /** The orders each lap was run with, first lap first. */
  orders: Orders[];
  /** The last few laps, by lap. */
  past: Map<number, PastLap>;
  /** When the winner took the flag. */
  wonAt: number | null;
  /** True once every car is home. */
  over: boolean;
}

const noOrders = (): Orders => ({
  pace: {},
  pit: {},
  plan: {},
  stints: {},
  cheapStop: [],
  decisions: {},
  letPast: {},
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
    orders: [],
    past: new Map(),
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

/** More laps than any car is likely to be behind the leader. */
const LAPS_KEPT = 5;

function startLap(race: LiveRace): void {
  const orders = race.queued;
  race.queued = noOrders();
  runLap(race, orders);
}

/** Works out the next lap for everyone. */
function runLap(race: LiveRace, orders: Orders): void {
  const { state } = race;
  const running = [...state.order];
  const stopsBefore = state.pitStops.length;
  const before = copyRace(state);
  advanceLap(state, orders);
  race.past.set(state.lap, { before, orders, planned: state.planned });
  race.past.delete(state.lap - LAPS_KEPT);
  race.orders[state.lap - 1] = orders;

  race.lapEnd =
    state.order[0]?.totalTime ??
    Math.max(...running.map((car) => car.totalTime));

  const stops = new Map(
    state.pitStops.slice(stopsBefore).map((s) => [s.driverId, s.timeLost]),
  );
  for (const car of running) {
    const { id } = car.entry.driver;
    const legs = race.legs[id];
    const start = legs.at(-1)?.end ?? 0;
    const end = car.totalTime;
    // Retired on the pit wall's orders, so there is no lap to show.
    if (end <= start) continue;
    const lost = stops.get(id) ?? 0;
    // The last bit of the lap is driven too, only through the pit lane.
    const pit = lost && lost + (end - start - lost) * (1 - PIT_ENTRY);
    const leg: Leg = {
      start,
      end,
      pit,
      stoppedAt: car.retired ? stopPoint(race, car, start) : null,
      bends: [],
    };
    // Held up from the moment the safety car came out, but not before it.
    const share = state.caution?.shares[id] ?? 0;
    if (share > 0 && share < (pit ? PIT_ENTRY : 1)) {
      leg.bends.push({ time: state.caution!.time, share });
    }
    legs.push(leg);
  }
}

/** Runs the race again from the start of a lap, after its orders changed. */
function runAgain(race: LiveRace, from: number): void {
  const { state, legs: old, clock } = race;
  const laps = Array.from(
    { length: state.lap - from + 1 },
    (_, i) => race.past.get(from + i)!.orders,
  );
  race.state = copyRace(race.past.get(from)!.before);
  race.legs = Object.fromEntries(
    Object.entries(old).map(([id, legs]) => [id, legs.slice(0, from - 1)]),
  );
  for (const orders of laps) runLap(race, orders);

  // Whatever has been seen stays as it was. Only the road ahead is new.
  for (const [id, legs] of Object.entries(race.legs)) {
    for (let i = from - 1; i < legs.length; i++) {
      const [was, now] = [old[id][i], legs[i]];
      if (!was) continue;
      const same =
        was.start === now.start && was.end === now.end && was.pit === now.pit;
      if (same) {
        legs[i] = was;
      } else if (was.start < clock && was.stoppedAt === null) {
        const seen = was.bends.filter((bend) => bend.time < clock);
        const ahead = now.bends.filter((bend) => bend.time > clock);
        const here = { time: clock, share: shareAt(was, clock) };
        now.bends = [...seen, here, ...ahead];
      }
    }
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

/** The times at which a car passes some points of its lap, start to end. */
const pointsOf = ({ start, end, pit, bends }: Leg) => [
  { time: start, share: 0 },
  ...bends,
  ...(pit > 0 ? [{ time: end - pit, share: PIT_ENTRY }] : []),
  { time: end, share: 1 },
];

/** How far around the lap a car is. */
function shareAt(leg: Leg, time: number): number {
  const points = pointsOf(leg);
  const next = points.findIndex((p) => p.time > time);
  if (next < 0) return 1;
  if (next === 0) return 0;
  const [a, b] = [points[next - 1], points[next]];
  return a.share + ((b.share - a.share) * (time - a.time)) / (b.time - a.time);
}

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

  const share = shareAt(leg, clock);
  if (leg.pit > 0 && clock > leg.end - leg.pit) {
    return { distance: i + share, status: "pits" };
  }
  const slot = i === 0 ? car.grid * GRID_SLOT * (1 - share) : 0;
  return { distance: i + share - slot, status: "racing" };
}

/** True once the player has seen both of their cars stop for good. */
export const bothOut = (race: LiveRace): boolean =>
  race.state.cars
    .filter((car) => car.isPlayer)
    .every((car) => ["stopped", "gone"].includes(placeOf(race, car).status));

/** Plays the rest of the race at once. The team's advice settles any decision. */
export function runToEnd(race: LiveRace): void {
  while (!race.over) {
    playOn(race, Infinity);
    for (const { id, advice } of openDecisions(race)) {
      answer(race, id, advice!);
    }
  }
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
  const points = pointsOf(leg);
  const next = points.findIndex((p) => p.share > share);
  if (next < 1) return leg.end;
  const [a, b] = [points[next - 1], points[next]];
  return a.time + ((b.time - a.time) * (share - a.share)) / (b.share - a.share);
}

export const SECTORS = 3;

/**
 * The last of the lines between sectors that a car has passed, in laps. Times
 * are taken there and stand until the next one, as on a real timing screen.
 */
export const lastLine = ({ distance }: Place): number =>
  // A little extra, for a distance of 2.9999999 on the line itself.
  Math.floor(Math.max(0, distance) * SECTORS + 1e-6) / SECTORS;

/** When a car was at a line it has passed. Null if it never got there. */
export function timeAtLine(
  race: LiveRace,
  car: RaceCar,
  line: number,
): number | null {
  if (line === 0) return 0;
  // The lap after the last one does not exist, but its start does.
  return Number.isInteger(line)
    ? (race.legs[car.entry.driver.id][line - 1]?.end ?? null)
    : timeAt(race, car, line);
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

/** A copy to try an order on, to see what would come of it. */
export function tryOut(
  race: LiveRace,
  change: (copy: LiveRace) => void,
): LiveRace {
  const past = [...race.past].map(([lap, was]): [number, PastLap] => [
    lap,
    { ...was, orders: structuredClone(was.orders) },
  ]);
  const copy: LiveRace = {
    ...race,
    state: copyRace(race.state),
    legs: Object.fromEntries(
      Object.entries(race.legs).map(([id, legs]) => [id, [...legs]]),
    ),
    queued: structuredClone(race.queued),
    orders: [...race.orders],
    past: new Map(past),
  };
  change(copy);
  return copy;
}

// Orders from the pit wall

/** Orders to stop on this lap must come before the last of its sectors. */
export const LAST_SECTOR = (SECTORS - 1) / SECTORS;

export const carOf = ({ state }: LiveRace, driverId: string): RaceCar =>
  state.cars.find((c) => c.entry.driver.id === driverId)!;

/** The lap a car is on, from 1, and how far around it. */
function onLap(race: LiveRace, driverId: string) {
  const { distance, status } = placeOf(race, carOf(race, driverId));
  const lap = Math.max(1, Math.floor(distance) + 1);
  return { lap, share: distance - lap + 1, status };
}

/** The first lap at the end of which a driver can still be told to stop. */
export function nextCall(race: LiveRace, driverId: string): number {
  const { lap, share } = onLap(race, driverId);
  const oldest = Math.max(1, race.state.lap - LAPS_KEPT + 1);
  return Math.max(oldest, share < LAST_SECTOR ? lap : lap + 1);
}

/** Changing tires on the final lap is not allowed, so the last call is early. */
export const canCallIn = (race: LiveRace, driverId: string) =>
  race.wonAt === null && nextCall(race, driverId) < race.state.setup.track.laps;

/** For a car many laps down, the lap may be too old to change any more. */
const ordersFor = (race: LiveRace, lap: number): Orders =>
  lap > race.state.lap
    ? race.queued
    : (race.past.get(lap)?.orders ?? noOrders());

/** Changes the orders for a lap, and runs it again if it is under way. */
function order(
  race: LiveRace,
  lap: number,
  change: (orders: Orders) => void,
): void {
  if (lap <= race.state.lap && !race.past.has(lap)) return;
  change(ordersFor(race, lap));
  if (lap <= race.state.lap) runAgain(race, lap);
}

/** True while the safety car is out, as everyone can see. */
export const underSafetyCar = ({ state, clock, lapEnd }: LiveRace): boolean =>
  state.conditions.at(-1)!.safetyCar ||
  (state.caution !== null && clock >= lapEnd);

export function setPace(race: LiveRace, driverId: string, pace: Pace): void {
  race.queued.pace[driverId] = pace;
}

/** A stop that is on its way, whoever it was that asked for it. */
export interface ComingStop {
  /** The car stops at the end of this lap. */
  lap: number;
  tires: Compound;
  /** Called by the player, not part of the plan. */
  called: boolean;
}

/** Incidents of a driver that the player has answered with a stop. */
const pitAnswers = ({ state }: LiveRace, orders: Orders, driverId: string) =>
  state.incidents.filter(
    (i) => orders.decisions[i.id] === "pit" && i.driverIds[0] === driverId,
  );

/** Incidents of a driver that the player has answered with a new plan. */
const planAnswers = ({ state }: LiveRace, orders: Orders, driverId: string) =>
  state.incidents.filter(
    (i) => orders.decisions[i.id] === "new-plan" && i.driverIds[0] === driverId,
  );

/** The race a lap on, if orders are waiting that change a driver's plan. */
function lookAhead(race: LiveRace, driverId: string): RaceState | null {
  const { state, queued } = race;
  if (state.finished) return null;
  const { pit, plan, stints } = queued;
  const changed =
    [pit, plan, stints].some((orders) => driverId in orders) ||
    pitAnswers(race, queued, driverId).length > 0 ||
    planAnswers(race, queued, driverId).length > 0;
  if (!changed) return null;
  return advanceLap(copyRace(state), queued);
}

/** The next stop, if it is on this lap or the player has asked for it. */
export function comingStop(
  race: LiveRace,
  driverId: string,
  ahead = lookAhead(race, driverId),
): ComingStop | null {
  const { lap, status } = onLap(race, driverId);
  if (status !== "racing" && status !== "pits") return null;
  // A car in the pits can only be on its way to the stop after this one.
  const first = status === "pits" ? lap + 1 : lap;
  const stops = [...race.state.pitStops, ...(ahead?.pitStops.slice(-24) ?? [])];
  const stop = stops.find((s) => s.driverId === driverId && s.lap >= first);
  if (!stop) return null;
  const orders = ordersFor(race, stop.lap);
  const called =
    driverId in orders.pit || pitAnswers(race, orders, driverId).length > 0;
  if (stop.lap > lap && !called) return null;
  return { lap: stop.lap, tires: stop.to, called };
}

export interface PlannedStint extends Stint {
  /** False once it is too late to change when it ends. */
  canMove: boolean;
}

/** What a driver is going to do, from the tires that are on the car now. */
export function currentPlan(race: LiveRace, driverId: string): PlannedStint[] {
  const { state, past } = race;
  const ahead = lookAhead(race, driverId);
  /** The plan as a lap begins. */
  const from = (lap: number): Stint[] => {
    if (lap <= state.lap) return past.get(lap)?.planned[driverId] ?? [];
    if (lap === state.lap + 1 && ahead) return ahead.planned[driverId] ?? [];
    return planLeft(carOf(race, driverId));
  };
  const afterStop = (lap: number): Stint[] => {
    const car = ahead?.cars.find((c) => c.entry.driver.id === driverId);
    return lap > state.lap && car ? planLeft(car) : from(lap + 1);
  };
  const { laps } = state.setup.track;
  const call = nextCall(race, driverId);
  const movable = (stints: Stint[]) =>
    stints.map((stint) => ({ ...stint, canMove: stint.endLap < laps }));

  const stop = comingStop(race, driverId, ahead);
  const { lap: now, status } = onLap(race, driverId);
  const lap = status === "pits" ? now + 1 : now;
  if (!stop) {
    // The latest plan that starts from these tires, even if it is for a lap
    // that the driver has yet to begin.
    const next = state.pitStops.find(
      (s) => s.driverId === driverId && s.lap >= lap,
    );
    return movable(from(next?.lap ?? state.lap + 1));
  }
  const { compound } = from(lap)[0] ?? { compound: stop.tires };
  return [
    { compound, endLap: stop.lap, canMove: stop.lap >= call },
    ...movable(afterStop(stop.lap)),
  ];
}

/** The first lap that a new plan can still change, and the race before it. */
export function planStart(race: LiveRace, driverId: string) {
  const lap = Math.min(nextCall(race, driverId), race.state.lap + 1);
  const before = race.past.get(lap)?.before ?? race.state;
  return { lap, before, car: before.cars[carOf(race, driverId).index] };
}

/** Takes back the plans asked for from a lap on. Returns the last style. */
function clearPlans(
  race: LiveRace,
  driverId: string,
  from: number,
): PlanStyle | undefined {
  let style: PlanStyle | undefined;
  for (let n = from; n <= race.state.lap + 1; n++) {
    const orders = ordersFor(race, n);
    style = orders.plan[driverId] ?? style;
    delete orders.plan[driverId];
    delete orders.stints[driverId];
    // The latest word counts, so this also replaces a plan agreed to before.
    for (const { id } of planAnswers(race, orders, driverId)) {
      orders.decisions[id] = "keep-plan";
    }
  }
  return style;
}

/** Puts a driver on a plan of the player's own, from the next call on. */
export function setStints(
  race: LiveRace,
  driverId: string,
  stints: Stint[],
): void {
  const { lap } = planStart(race, driverId);
  // The first tires are gone by then if a stop can no longer be moved.
  const left = stints
    .filter((stint) => stint.endLap >= lap)
    .map(({ compound, endLap }) => ({ compound, endLap }));
  const stop = comingStop(race, driverId);
  if (stop?.called && stop.lap !== left[0].endLap) cancelCall(race, driverId);
  const style = clearPlans(race, driverId, lap);
  for (let n = lap; n <= race.state.lap + 1; n++) {
    delete ordersFor(race, n).pit[driverId];
  }
  order(race, lap, (orders) => {
    orders.stints[driverId] = left;
    // An edited plan keeps the style it started from.
    if (style) orders.plan[driverId] = style;
  });
}

export interface RecentStop {
  stop: PitStopRow;
  status: "under way" | "done";
  /** The stop was in the plan, not forced by the race or called by the player. */
  planned: boolean;
}

/** A stop on this lap or the last one, so another so soon may be a mistake. */
export function recentStop(
  race: LiveRace,
  driverId: string,
): RecentStop | null {
  const { state } = race;
  const { lap, status } = onLap(race, driverId);
  const isPast = (stop: PitStopRow) =>
    stop.driverId === driverId &&
    (stop.lap < lap || (stop.lap === lap && status === "pits"));
  const stop = state.pitStops.findLast(isPast);
  if (!stop || lap - stop.lap > 1) return null;
  return {
    stop,
    status: status === "pits" && stop.lap === lap ? "under way" : "done",
    planned: !state.replans.some(
      (r) => r.driverId === driverId && r.lap === stop.lap,
    ),
  };
}

/**
 * Calls a driver in at the first chance. If a stop is coming already, it
 * changes the tires for it, which can be done until the car is in the pits.
 */
export function callIn(
  race: LiveRace,
  driverId: string,
  tires: PitCall,
  onLap = nextCall(race, driverId),
): void {
  const stop = comingStop(race, driverId);
  const lap = stop?.lap ?? onLap;
  // For a car so far behind that the safety car is not out on its lap yet.
  const cheap =
    underSafetyCar(race) &&
    lap <= race.state.lap &&
    !ordersFor(race, lap).cheapStop.includes(driverId);
  const saves = cheap && (!stop || lap < race.state.lap);
  const same =
    stop &&
    (stop.tires === tires ||
      tires === "auto" ||
      (tires === "slicks" && isDry(stop.tires)));
  if (same && !saves) return;
  if (!stop && !canCallIn(race, driverId)) return;
  order(race, lap, (orders) => {
    orders.pit[driverId] = same ? stop.tires : tires;
    if (saves) orders.cheapStop.push(driverId);
  });
}

/** Takes back a call, as long as the car is not in its last sector. */
export function cancelCall(race: LiveRace, driverId: string): void {
  const stop = comingStop(race, driverId);
  if (!stop?.called || stop.lap < nextCall(race, driverId)) return;
  order(race, stop.lap, (orders) => {
    delete orders.pit[driverId];
    for (const { id, options } of pitAnswers(race, orders, driverId)) {
      orders.decisions[id] = options.find((option) => option !== "pit")!;
    }
    orders.cheapStop = orders.cheapStop.filter((id) => id !== driverId);
  });
}

/** The style of plan a driver is on. Null for a plan of the player's own. */
export function currentStyle(
  race: LiveRace,
  driverId: string,
): PlanStyle | null {
  const car = carOf(race, driverId);
  const { plan } = lookAhead(race, driverId)?.cars[car.index] ?? car;
  return plan.custom ? null : plan.style;
}

/**
 * Puts a driver on the strategist's plan of a style, from the next call on. It
 * replaces any edits. Going back to the style before leaves that plan as it was.
 * The race screen no longer offers it, but records of older races have it.
 */
export function switchPlan(
  race: LiveRace,
  driverId: string,
  style: PlanStyle,
): void {
  if (currentStyle(race, driverId) === style) return;
  const { lap, car } = planStart(race, driverId);
  clearPlans(race, driverId, lap);
  order(race, lap, (orders) => {
    if (car.plan.custom || car.plan.style !== style) {
      orders.plan[driverId] = style;
    }
  });
}

/**
 * Tells a driver to let their teammate through, or takes that back. It starts
 * on this lap if there is time, and stands until the teammate is ahead.
 */
export function letPast(race: LiveRace, driverId: string, on: boolean): void {
  const lap = Math.min(nextCall(race, driverId), race.state.lap + 1);
  order(race, lap, (orders) => {
    orders.letPast[driverId] = on;
  });
}

/**
 * The lap a driver stops on if an incident is answered with a stop. That is as
 * soon as possible, but a change for the weather waits until the track seems
 * ready for the new tires.
 */
export function answerLap(race: LiveRace, incident: Incident): number {
  const { state } = race;
  const next = state.lap + 1;
  if (incident.kind === "strategy") return next;
  let lap = Math.min(next, nextCall(race, incident.driverIds[0]));
  if (incident.kind !== "weather-change") return lap;
  const { entry } = carOf(race, incident.driverIds[0]);
  const bestOn = (n: number) =>
    bestCompoundClass(
      n <= state.lap
        ? readTrack(state, entry, n)
        : expectTrack(state, entry, n),
    );
  while (lap < next && bestOn(lap + 1) !== bestOn(next + 1)) lap++;
  return lap;
}

/** The lap a car is on, as everyone can see. */
export const currentLap = (race: LiveRace, driverId: string): number =>
  onLap(race, driverId).lap;

/** A driver told to stop does so on this lap if there is still time. */
export function answer(
  race: LiveRace,
  incidentId: number,
  option: DecisionOption,
): void {
  const { state, queued } = race;
  queued.decisions[incidentId] = option;
  const incident = state.incidents.find((i) => i.id === incidentId);
  if (option === "new-plan" && incident) {
    const [id] = incident.driverIds;
    delete queued.plan[id];
    delete queued.stints[id];
  }
  if (option !== "pit" || !incident) return;
  const [id] = incident.driverIds;
  const lap = answerLap(race, incident);
  if (lap > state.lap) return;
  const onWeather =
    incident.kind === "safety-car" || incident.kind === "weather-change";
  if (onWeather) {
    // The stop settles it, so there is nothing left to do a lap later.
    queued.decisions[incidentId] = "hold";
    callIn(race, id, incident.tires ?? "auto", lap);
  } else {
    const { orders } = race.past.get(incident.lap)!;
    orders.decisions[incidentId] = option;
    runAgain(race, incident.lap);
  }
}
