import type { RaceCar } from "../sim/race-types.ts";
import { isWorthwhile, lossAfter, type DamagedPart } from "../sim/repairs.ts";
import { createReport, replan, SWAP_GAP } from "../sim/race.ts";
import {
  bestCompoundClass,
  INTERMEDIATE_LIMIT,
  SLICKS_LIMIT,
} from "../sim/tires.ts";
import type {
  Compound,
  Pace,
  PlanStyle,
  ResultRow,
  Stint,
} from "../sim/types.ts";
import { nextWetness } from "../sim/weather.ts";
import {
  fastestRest,
  nextRejoin,
  type FastestFromHere,
  type Rejoin,
} from "./fastest.ts";
import { checkPlan, stopsByStyle } from "./pit-advice.ts";
import { MOST_STINTS } from "./plan-editor.ts";
import {
  canCallIn,
  comingStop,
  currentPlan,
  currentStyle,
  hasShown,
  homeAt,
  lapsDone,
  nextCall,
  openDecisions,
  placeOf,
  timeAt,
  underSafetyCar,
  type ComingStop,
  type LiveRace,
  type Place,
  type PlannedStint,
} from "./race-day.ts";
import {
  describeDecision,
  raceMessages,
  surname,
  type DecisionCard,
  type RaceMessage,
} from "./race-messages.ts";
import {
  raceForecast,
  skyFor,
  type Forecast,
  type Sky,
} from "./weather-outlook.ts";

export interface BoardRow {
  driverId: string;
  code: string;
  name: string;
  teamId: string;
  isPlayer: boolean;
  position: number;
  status: Place["status"];
  /** To the leader. */
  gap: string;
  /** To the car ahead. Empty for the leader and for cars in the pits or out. */
  interval: string;
  tires: Compound;
}

/** Another car as seen from one of the player's. */
export interface Rival {
  code: string;
  name: string;
  /** Seconds or laps between the two. */
  gap: string;
  /** Seconds the gap grows each lap, or shrinks if below 0. */
  trend: number | null;
  inPits: boolean;
}

export interface DriverCard {
  driverId: string;
  name: string;
  position: number;
  grid: number;
  /** Null where there is no such car, such as ahead of the leader. */
  ahead: Rival | null;
  behind: Rival | null;
  leader: Rival | null;
  out: string | null;
  home: boolean;
  tires: Compound;
  tireAge: number;
  /** Percent. */
  tireLife: number;
  pace: Pace;
  /** Null while on a plan the player has edited. */
  plan: PlanStyle | null;
  /** The rest of the race as planned, from the tires on the car. */
  stints: PlanRow[];
  /** Why the plan breaks the rules, if it does. */
  planProblem: string | null;
  canAddStop: boolean;
  /** Stops still to come on each of the strategist's plans, if known. */
  styleStops: Record<PlanStyle, number> | null;
  /** The whole race on tires: what has been, then the plan. */
  tireHistory: Stint[];
  /** A stop that is on its way. */
  box: BoxCard | null;
  /** The lap at the end of which a driver called now would stop, if any. */
  boxLap: number | null;
  /** The strategist's tires for the next stop. */
  suggested: Compound;
  damage: DamageNote[];
  /** Where a stop should put the driver, called or not. */
  rejoin: Rejoin | null;
  /** The teammate right behind, or one the driver has been told to let past. */
  letPast: {
    name: string;
    ordered: boolean;
    /** Close enough for it to happen, going by the gap on the road. */
    close: boolean;
  } | null;
  /** The last lap the driver was seen to finish. */
  lastLap: {
    time: string;
    /** Seconds slower than the lap before, or quicker if below 0. */
    change: number | null;
  } | null;
  /** The fastest way to finish the race from here, and how the plan compares. */
  fastest: FastestFromHere | null;
}

export interface DamageNote {
  part: DamagedPart;
  /** Seconds a lap. */
  loss: number;
  /** The same after a stop, or null if there is nothing more to do. */
  after: number | null;
  /** Too few laps are left for the repair to win back its time. */
  tooLate: boolean;
}

export interface PlanRow extends PlannedStint {
  /** The earliest and latest lap the stop can be moved to. */
  earliest: number;
  latest: number;
  /** Percent of the tires used up by the end, if the driver holds the pace. */
  used: number;
}

export interface BoxCard extends ComingStop {
  thisLap: boolean;
  /** The call can still be taken back. */
  canCancel: boolean;
}

type TireKind = "slicks" | "intermediate" | "wet";

export interface Conditions {
  sky: Sky;
  /** Percent. 0 is standing water. */
  dryness: number;
  trend: "drying" | "wetter" | "steady";
  /** The quickest tires on the track as it is now. */
  best: TireKind;
  /** When other tires become quicker, if the weather stays as it is. */
  change: { to: TireKind; lap: number } | null;
  /** The part of the dryness scale that suits each kind, wettest first. */
  zones: { tires: TireKind; share: number }[];
}

export interface RaceView {
  lap: number;
  laps: number;
  flag: "green" | "safety-car" | "finished";
  conditions: Conditions;
  forecast: Forecast;
  board: BoardRow[];
  drivers: DriverCard[];
  messages: RaceMessage[];
  decisions: DecisionCard[];
  results: ResultRow[] | null;
}

const isOut = (place: Place) =>
  place.status === "stopped" || place.status === "gone";

interface Spot {
  car: RaceCar;
  place: Place;
}

/** The time between two cars on the road, or laps if it is that far. */
function gapBetween(race: LiveRace, front: Spot, rear: Spot): string {
  const apart = front.place.distance - rear.place.distance;
  if (apart >= 1) {
    const laps = Math.floor(apart);
    return `${laps} ${laps === 1 ? "lap" : "laps"}`;
  }
  const home = rear.place.status === "home" ? homeAt(race, rear.car) : null;
  const passed =
    home === null
      ? timeAt(race, front.car, rear.place.distance)
      : homeAt(race, front.car);
  if (passed === null) return "0.0";
  return Math.max(0, (home ?? race.clock) - passed).toFixed(1);
}

const TREND_LAPS = 3;

/**
 * How much the gap has changed per lap lately, from laps both cars have been
 * seen to finish. Pit stops say nothing about pace, so it starts after those.
 */
function gapTrend(
  race: LiveRace,
  front: RaceCar,
  rear: RaceCar,
): number | null {
  const [a, b] = [front, rear].map((car) => race.legs[car.entry.driver.id]);
  const last = b.findLastIndex(
    (leg, i) => leg.end <= race.clock && a[i]?.end <= race.clock,
  );
  let from = last;
  while (from > 0 && last - from < TREND_LAPS && !a[from].pit && !b[from].pit) {
    from--;
  }
  if (last < 1 || from === last) return null;
  const gapAfter = (i: number) => b[i].end - a[i].end;
  return (gapAfter(last) - gapAfter(from)) / (last - from);
}

/** 81.234 seconds as 1:21.2, the way a pit board shows it. */
const lapTime = (seconds: number): string => {
  const tenths = Math.round(seconds * 10);
  const rest = ((tenths % 600) / 10).toFixed(1).padStart(4, "0");
  return `${Math.floor(tenths / 600)}:${rest}`;
};

function lastLapOf(race: LiveRace, driverId: string): DriverCard["lastLap"] {
  const legs = race.legs[driverId];
  const last = legs.findLastIndex(
    (leg) => leg.end <= race.clock && leg.stoppedAt === null,
  );
  if (last < 0) return null;
  const time = (i: number) => legs[i].end - legs[i].start;
  return {
    time: lapTime(time(last)),
    change: last > 0 ? time(last) - time(last - 1) : null,
  };
}

/** Whether a driver can be told to let their teammate past, or has been. */
function teamOrder(
  race: LiveRace,
  own: Spot,
  running: Spot[],
): DriverCard["letPast"] {
  const at = running.indexOf(own);
  const { car } = own;
  if (at < 0 || own.place.status === "home") return null;
  const { id } = car.entry.driver;
  const { swaps } = race.state;
  // Worked out for this lap already, but not seen to the end yet.
  const underWay = swaps.some(
    (s) => s.driverId === id && !hasShown(race, id, s.lap),
  );
  const ordered = race.queued.letPast[id] ?? (car.lettingPast || underWay);
  const right = running[at + 1];
  const mate = ordered
    ? running.find((o) => o !== own && o.car.isPlayer)
    : right?.car.isPlayer
      ? right
      : undefined;
  if (!mate) return null;
  const gap = Number(gapBetween(race, own, mate));
  return {
    name: surname(mate.car.entry.driver.name),
    ordered,
    close: underWay || (mate === right && gap <= SWAP_GAP),
  };
}

/** Everything on the race screen, except where the dots are. */
export function raceView(race: LiveRace): RaceView {
  const { state } = race;
  const { track } = state.setup;
  const order = state.cars
    .map((car) => ({ car, place: placeOf(race, car) }))
    .sort(
      (a, b) =>
        Number(isOut(a.place)) - Number(isOut(b.place)) ||
        b.place.distance - a.place.distance ||
        // Home on the same lap: first across the line.
        (homeAt(race, a.car) ?? 0) - (homeAt(race, b.car) ?? 0) ||
        a.car.grid - b.car.grid,
    );
  const leader = order[0];

  const lastLap = (car: RaceCar) => {
    const lap = Math.floor(Math.max(0, placeOf(race, car).distance));
    return state.laps.findLast(
      (row) => row.driverId === car.entry.driver.id && row.lap <= lap,
    );
  };

  const running = order.filter((o) => !isOut(o.place));

  const board = order.map((entry, i): BoardRow => {
    const { car, place } = entry;
    const { driver, teamId } = car.entry;
    return {
      driverId: driver.id,
      code: driver.code,
      name: driver.name,
      teamId,
      isPlayer: car.isPlayer,
      position: i + 1,
      status: place.status,
      gap: isOut(place)
        ? "Out"
        : place.status === "pits"
          ? "Pits"
          : i === 0
            ? "Leader"
            : `+${gapBetween(race, leader, entry)}`,
      interval:
        i === 0 || isOut(place) || place.status === "pits"
          ? ""
          : `+${gapBetween(race, order[i - 1], entry)}`,
      tires: lastLap(car)?.compound ?? car.compoundsUsed[0],
    };
  });

  const drivers = state.cars
    .filter((car) => car.isPlayer)
    .map((car): DriverCard => {
      const { id, name } = car.entry.driver;
      const index = order.findIndex((o) => o.car === car);
      const entry = order[index];
      const { place } = entry;
      const at = running.indexOf(entry);
      const rival = (other: Spot | undefined): Rival | null => {
        if (at < 0 || !other || other === entry) return null;
        const inFront = running.indexOf(other) < at;
        const [front, rear] = inFront ? [other, entry] : [entry, other];
        const { code, name: rivalName } = other.car.entry.driver;
        return {
          code,
          name: rivalName,
          gap: gapBetween(race, front, rear),
          trend: gapTrend(race, front.car, rear.car),
          inPits: other.place.status === "pits",
        };
      };
      const row = lastLap(car);
      return {
        driverId: id,
        name,
        position: index + 1,
        grid: car.grid,
        ahead: rival(running[at - 1]),
        behind: rival(running[at + 1]),
        leader: rival(running[0]),
        out: isOut(place) ? (car.retired ?? "Retired") : null,
        home: place.status === "home",
        tires: board[index].tires,
        tireAge: row?.tireAge ?? 0,
        tireLife: Math.round(Math.max(0, 1 - (row?.tireWear ?? 0)) * 100),
        pace: race.queued.pace[id] ?? car.pace,
        plan: currentStyle(race, id),
        ...pitWall(race, car, place),
        damage: knownDamage(race, car),
        letPast: teamOrder(race, entry, running),
        lastLap: lastLapOf(race, id),
      };
    });

  return {
    lap: Math.min(track.laps, lapsDone(race) + 1),
    laps: track.laps,
    flag:
      race.wonAt !== null
        ? "finished"
        : underSafetyCar(race)
          ? "safety-car"
          : "green",
    conditions: describeConditions(race),
    forecast: raceForecast(state),
    board,
    drivers,
    messages: raceMessages(race),
    decisions: openDecisions(race).map((i) => describeDecision(race, i)),
    results: race.over ? createReport(state).results : null,
  };
}

const kindFor = (wetness: number): TireKind => {
  const best = bestCompoundClass(wetness);
  return best === "dry" ? "slicks" : best;
};

const ZONES: Conditions["zones"] = [
  { tires: "wet", share: 1 - INTERMEDIATE_LIMIT },
  { tires: "intermediate", share: INTERMEDIATE_LIMIT - SLICKS_LIMIT },
  { tires: "slicks", share: SLICKS_LIMIT },
];

/** What can be seen from the pit wall. Rain yet to start or stop is unknown. */
function describeConditions(race: LiveRace): Conditions {
  const { state } = race;
  const { rain, wetness } = state.conditions.at(-1)!;
  const next = nextWetness(wetness, rain);
  const best = kindFor(wetness);

  let change: Conditions["change"] = null;
  let ahead = next;
  for (let lap = state.lap + 1; lap <= state.setup.track.laps; lap++) {
    if (kindFor(ahead) !== best) {
      change = { to: kindFor(ahead), lap };
      break;
    }
    ahead = nextWetness(ahead, rain);
  }
  return {
    sky: skyFor(rain),
    dryness: Math.round((1 - wetness) * 100),
    trend:
      Math.abs(next - wetness) < 0.005
        ? "steady"
        : next < wetness
          ? "drying"
          : "wetter",
    best,
    change,
    zones: ZONES,
  };
}

/** The plan and the stops of one driver, and what can be changed. */
function pitWall(race: LiveRace, car: RaceCar, place: Place) {
  const { id } = car.entry.driver;
  const { laps } = race.state.setup.track;
  const racing = place.status === "racing" || place.status === "pits";
  const plan = racing ? currentPlan(race, id) : [];
  const call = nextCall(race, id);
  const stop = racing ? comingStop(race, id) : null;
  const onLap = Math.floor(Math.max(0, place.distance)) + 1;

  const check = racing ? checkPlan(race, id, plan) : null;
  const stints = plan.map((stint, i): PlanRow => {
    const before = plan[i - 1]?.endLap;
    return {
      ...stint,
      used: check!.used[i],
      earliest: before === undefined ? call : Math.max(call, before + 1),
      latest: Math.min(laps - 1, (plan[i + 1]?.endLap ?? laps) - 1),
    };
  });
  const isDone = (s: { driverId: string; lap: number }) =>
    s.driverId === id &&
    (s.lap < onLap || (s.lap === onLap && place.status === "pits"));
  const past = race.state.pitStops
    .filter(isDone)
    .map(({ from, lap }) => ({ compound: from, endLap: lap }));
  const from = (i: number) => Math.max(call - 1, plan[i - 1]?.endLap ?? 0);
  return {
    stints,
    planProblem: check?.problem ?? null,
    fastest: racing ? fastestRest(race, id, plan) : null,
    rejoin: racing ? nextRejoin(race, id) : null,
    canAddStop:
      plan.length < MOST_STINTS &&
      plan.some((stint, i) => stint.endLap - from(i) >= 2),
    styleStops: racing ? stopsByStyle(race, id) : null,
    tireHistory: [...past, ...stints],
    box: stop && {
      ...stop,
      thisLap: stop.lap === onLap,
      canCancel: stop.called && stop.lap >= call,
    },
    boxLap: racing && canCallIn(race, id) ? call : null,
    suggested: plan[1]?.compound ?? freshTires(race, car),
  };
}

/** The strategist's pick for a stop that is not in the plan. */
function freshTires({ state }: LiveRace, car: RaceCar): Compound {
  const { wetness } = state.weather[state.lap];
  const best = bestCompoundClass(wetness);
  if (best !== "dry") return best;
  const lap = Math.min(state.lap, state.setup.track.laps - 1);
  return replan({ ...state, lap }, car, car.plan.style, null).stints[0]
    .compound;
}

/**
 * What is wrong with a car, as far as anyone has seen. Damage counts once the
 * leader has finished the lap it happened on, and repairs once they are done.
 */
function knownDamage(race: LiveRace, car: RaceCar): DamageNote[] {
  const { state, past } = race;
  const { id } = car.entry.driver;
  const coming = state.pitStops.find(
    (s) => s.driverId === id && !hasShown(race, id, s.lap),
  );
  const { wounds } =
    (coming && past.get(coming.lap)?.before.cars[car.index]) ?? car;
  const done = lapsDone(race);
  const tooLate = !isWorthwhile(wounds, state.setup.track.laps - done - 1);
  return wounds
    .filter((w) => w.lap <= done)
    .map((w) => ({
      part: w.part,
      loss: w.loss,
      after: w.patched ? null : lossAfter(w),
      tooLate,
    }));
}
