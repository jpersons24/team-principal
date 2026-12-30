import type { RaceCar, ResultRow } from "../sim/race-types.ts";
import { createReport, replan } from "../sim/race.ts";
import {
  bestCompoundClass,
  INTERMEDIATE_LIMIT,
  SLICKS_LIMIT,
} from "../sim/tires.ts";
import type { Compound, Pace, PlanStyle } from "../sim/types.ts";
import { nextWetness } from "../sim/weather.ts";
import {
  canCallIn,
  homeAt,
  lapsDone,
  openDecisions,
  placeOf,
  recentStop,
  timeAt,
  type LiveRace,
  type Place,
} from "./race-day.ts";
import {
  describeDecision,
  describeNextStop,
  raceMessages,
  surname,
  type DecisionCard,
  type RaceMessage,
} from "./race-messages.ts";
import { skyFor, type Sky } from "./weather-outlook.ts";

export interface BoardRow {
  driverId: string;
  code: string;
  name: string;
  teamId: string;
  isPlayer: boolean;
  position: number;
  status: Place["status"];
  gap: string;
  tires: Compound;
}

export interface DriverCard {
  driverId: string;
  name: string;
  position: number;
  grid: number;
  out: string | null;
  home: boolean;
  tires: Compound;
  tireAge: number;
  /** Percent. */
  tireLife: number;
  pace: Pace;
  /** Null while on a plan the player has edited. */
  plan: PlanStyle | null;
  /** What the strategist will do if nobody says otherwise. */
  nextStop: string;
  /** Tires asked for at the next stop. */
  calledIn: Compound | null;
  /** Tires for a stop at the end of this lap. */
  stoppingFor: Compound | null;
  canCallIn: boolean;
  damage: number;
  /** The teammate right behind, who could be let past. */
  teammateBehind: string | null;
  lettingPast: boolean;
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
  /** First lap on new tires for a driver called in now. */
  newTiresLap: number | null;
  /** The part of the dryness scale that suits each kind, wettest first. */
  zones: { tires: TireKind; share: number }[];
}

export interface RaceView {
  lap: number;
  laps: number;
  flag: "green" | "safety-car" | "finished";
  conditions: Conditions;
  board: BoardRow[];
  drivers: DriverCard[];
  messages: RaceMessage[];
  decisions: DecisionCard[];
  results: ResultRow[] | null;
}

const isOut = (place: Place) =>
  place.status === "stopped" || place.status === "gone";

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
  const conditions = state.conditions.at(-1)!;

  const lastLap = (car: RaceCar) => {
    const lap = Math.floor(Math.max(0, placeOf(race, car).distance));
    return state.laps.findLast(
      (row) => row.driverId === car.entry.driver.id && row.lap <= lap,
    );
  };

  const gapOf = ({ car, place }: (typeof order)[number]): string => {
    if (isOut(place)) return "Out";
    if (place.status === "pits") return "Pits";
    if (car === leader.car) return "Leader";
    const behind = leader.place.distance - place.distance;
    if (behind >= 1) {
      const laps = Math.floor(behind);
      return `+${laps} ${laps === 1 ? "lap" : "laps"}`;
    }
    const home = place.status === "home" ? homeAt(race, car) : null;
    const ahead =
      home === null ? timeAt(race, leader.car, place.distance) : race.wonAt;
    if (ahead === null) return "";
    return `+${Math.max(0, (home ?? race.clock) - ahead).toFixed(1)}`;
  };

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
      gap: gapOf(entry),
      tires: lastLap(car)?.compound ?? car.compoundsUsed[0],
    };
  });

  const drivers = state.cars
    .filter((car) => car.isPlayer)
    .map((car): DriverCard => {
      const { id, name } = car.entry.driver;
      const index = order.findIndex((o) => o.car === car);
      const { place } = order[index];
      const row = lastLap(car);
      const queued = race.queued.pit[id];
      const recent = recentStop(race, id);
      const inOrder = state.order.indexOf(car);
      const behind = state.order[inOrder + 1];
      const teammate = inOrder >= 0 && behind?.isPlayer ? behind : null;
      return {
        driverId: id,
        name,
        position: index + 1,
        grid: car.grid,
        out: isOut(place) ? (car.retired ?? "Retired") : null,
        home: place.status === "home",
        tires: board[index].tires,
        tireAge: row?.tireAge ?? 0,
        tireLife: Math.round(Math.max(0, 1 - (row?.tireWear ?? 0)) * 100),
        pace: race.queued.pace[id] ?? car.pace,
        plan: race.queued.plan[id] ?? (car.plan.custom ? null : car.plan.style),
        nextStop: nextStop(race, car),
        calledIn: queued && queued !== "auto" ? queued : null,
        stoppingFor: recent && recent.status !== "done" ? recent.stop.to : null,
        canCallIn: canCallIn(race) || (recent?.canChange ?? false),
        damage: knownDamage(race, car),
        teammateBehind: teammate && surname(teammate.entry.driver.name),
        lettingPast: race.queued.letPast.includes(id),
      };
    });

  return {
    lap: Math.min(track.laps, lapsDone(race) + 1),
    laps: track.laps,
    flag:
      race.wonAt !== null
        ? "finished"
        : conditions.safetyCar
          ? "safety-car"
          : "green",
    conditions: describeConditions(race),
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
    newTiresLap: canCallIn(race) ? state.lap + 2 : null,
    zones: ZONES,
  };
}

function nextStop(race: LiveRace, car: RaceCar): string {
  const switched = race.queued.plan[car.entry.driver.id];
  if (switched) return describeNextStop(replan(race.state, car, switched), 0);
  const text = describeNextStop(car.plan, car.stint);
  return car.plan.custom ? `Your own plan. ${text}` : text;
}

/** Damage counts once the leader has finished the lap it happened on. */
function knownDamage(race: LiveRace, car: RaceCar): number {
  const reported = race.state.incidents.some(
    ({ kind, lap, driverIds }) =>
      (kind === "damage" || kind === "car-trouble") &&
      driverIds[0] === car.entry.driver.id &&
      lap <= lapsDone(race),
  );
  return reported ? car.damage : 0;
}
