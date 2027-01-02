import type {
  DecisionOption,
  Incident,
  IncidentKind,
  Proposal,
  RaceCar,
  RaceCommands,
  RaceReport,
  RaceSetup,
  RaceState,
  SafetyCarCall,
} from "./race-types.ts";
import { expectTrack, guessNextLap, rainAhead, readTrack } from "./forecast.ts";
import { contactChance, isLow, paceDeficit, passChance } from "./race-pace.ts";
import {
  addWound,
  isWorthwhile,
  partFor,
  possibleRepair,
  repair,
} from "./repairs.ts";
import { gaussian, rngFor } from "./rng.ts";
import {
  estimatePlan,
  fastestPlans,
  forecastWetStints,
  recommendPlans,
  timePlan,
  type Situation,
  type TimedPlan,
} from "./strategy.ts";
import {
  bestCompoundClass,
  compoundPenalty,
  isDry,
  suits,
  wearPenalty,
  wearPerLap,
} from "./tires.ts";
import {
  compareTraffic,
  rejoinAfter,
  TRAFFIC_LAPS,
  usualTraffic,
} from "./traffic.ts";
import { tuning } from "./tuning.ts";
import type {
  Compound,
  Pace,
  PlanStyle,
  RaceEntry,
  RacePlan,
  ResultRow,
  Stint,
} from "./types.ts";
import {
  createWeather,
  nextWetness,
  rainNow,
  type LapWeather,
} from "./weather.ts";

export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

/** Keys that keep each use of randomness separate. Weather uses 1. */
const STREAM = {
  plan: 2,
  form: 3,
  qualifying: 4,
  pace: 5,
  events: 6,
  pitStop: 7,
  overtake: 8,
  safetyCar: 9,
  advice: 10,
  reaction: 11,
  forecast: 12,
  replan: 13,
  damage: 14,
  gamble: 15,
} as const;

const paceTime = (pace: Pace): number => {
  switch (pace) {
    case "push":
      return -tuning.pushGain;
    case "hold":
      return 0;
    case "save":
      return tuning.saveCost;
    case "defend":
      return 0.1;
  }
};
const PACE_RISK: Record<Pace, number> = {
  push: 1.7,
  hold: 1,
  save: 0.6,
  defend: 1.2,
};
/** How much of a rival's chance to pass is left against a defending driver. */
const DEFENDED = 0.25;

/** The causes of trouble that a driver brought on themself. */
export const MISTAKES = ["First-lap contact", "Driver error"];
/** The start of the cause when a failed pass damages the car. */
export const CONTACT = "Contact with";
export const WORN_TIRES = "Worn tires";

/** A driver gives up a place to a teammate who is within this many seconds. */
export const SWAP_GAP = 2;
/** Laps a driver stays behind a teammate they have let past. */
const SWAP_HOLDS = 3;

/** The pit lane begins this far around the lap. */
export const PIT_ENTRY = 0.96;

/** In a fixed order, as incident ids are made from it. */
const INCIDENT_KINDS: IncidentKind[] = [
  "crash",
  "spin",
  "damage",
  "puncture",
  "breakdown",
  "car-trouble",
  "safety-car",
  "weather-change",
  "slow-stop",
  "teammates-fighting",
  "strategy",
];

function noise(entry: RaceEntry): number {
  return (
    (0.12 + (100 - entry.driver.ratings.consistency) * 0.006) * tuning.lapNoise
  );
}

/** Both cars of a team get the same forecast, from the same strategist. */
function forecast(
  { seed, entries }: RaceSetup,
  weather: LapWeather[],
  entry: RaceEntry,
  lap: number,
) {
  const team = entries.findIndex((e) => e.teamId === entry.teamId);
  const rng = rngFor(seed, STREAM.forecast, team, lap);
  return forecastWetStints(weather, lap, entry.strategist, rng);
}

/** The wet laps the player's strategist expects, as seen from the grid. */
export function expectedWetStints(setup: RaceSetup) {
  const { seed, track, entries, playerDriverIds } = setup;
  const own = entries.find((e) => playerDriverIds?.includes(e.driver.id))!;
  return forecast(setup, createWeather(seed, track), own, 0);
}

/** The strategist's three plans for one car on the grid. */
export function plansFor(
  setup: RaceSetup,
  index: number,
  weather = createWeather(setup.seed, setup.track),
): Record<PlanStyle, RacePlan> {
  const { seed, track, entries } = setup;
  const entry = entries[index];
  return recommendPlans(track, entry, rngFor(seed, STREAM.plan, index), {
    lap: 0,
    wear: 0,
    used: [],
    wetStints: forecast(setup, weather, entry, 0),
  });
}

/** The fastest plans from the grid for one car, one for each number of stops. */
export function fastestFromGrid(
  setup: RaceSetup,
  index: number,
  wetness: number[],
): TimedPlan[] {
  const entry = setup.entries[index];
  const weather = createWeather(setup.seed, setup.track);
  return fastestPlans(setup.track, entry, wetness, {
    lap: 0,
    wear: 0,
    used: [],
    wetStints: forecast(setup, weather, entry, 0),
  });
}

/** The same from the middle of a race, on the tires that are on the car. */
export function fastestFromHere(
  state: RaceState,
  car: RaceCar,
  wetness: number[],
  stopNowSaves: number,
): TimedPlan[] {
  const { track } = state.setup;
  const now = {
    ...situationOf(state, car),
    traffic: trafficFor(state, car, stopNowSaves),
    repair: possibleRepair(car.wounds),
  };
  return fastestPlans(track, car.entry, wetness, now, stopNowSaves);
}

/**
 * What the cars around it cost a car after a stop. For stops a few laps away
 * that comes from where everyone is now, and for later ones it is the usual.
 */
export function trafficFor(
  state: RaceState,
  car: RaceCar,
  stopNowSaves = 0,
): (lap: number, tires: Compound) => number {
  const { lap: done, setup, weather } = state;
  const { track } = setup;
  const usual = usualTraffic(track);
  const known = new Map<string, number>();
  return (lap, tires) => {
    // On a wet track nobody can tell how quick the others will be.
    const dry = isDry(car.compound) && isDry(tires);
    if (lap > done + TRAFFIC_LAPS || !dry || weather[done].wetness > 0) {
      return usual;
    }
    const key = `${lap} ${tires}`;
    const pitLoss = track.pitLoss - (lap === done + 1 ? stopNowSaves : 0);
    const seconds =
      known.get(key) ??
      compareTraffic(track, rejoinAfter(state, car, done, lap, tires, pitLoss));
    known.set(key, seconds);
    return seconds;
  };
}

/**
 * The wet laps a crew expects from here. They go by how wet they take the track
 * to be now, and rain that has yet to start does not count.
 */
function wetAhead(state: RaceState, entry: RaceEntry): Stint[] {
  const { setup, lap, weather } = state;
  const now = weather[lap];
  if (now.wetness === 0 && rainNow(now) === 0) return [];
  const off = readTrack(state, entry, lap) - now.wetness;
  const view = weather.map((w, n) =>
    n > lap && w.wetness > 0
      ? { ...w, wetness: Math.min(1, Math.max(0, w.wetness + off)) }
      : w,
  );
  return forecast(setup, view, entry, lap);
}

/** Where a car stands, for a new plan. See replan for the tires. */
function situationOf(
  state: RaceState,
  car: RaceCar,
  fitting?: Compound | null,
): Situation {
  const { setup, lap } = state;
  const stopping = fitting !== undefined;
  const fitted = stopping ? (fitting ?? undefined) : car.compound;
  // Slicks go on for a dry track, whatever it will really be like.
  const wetStints = fitting === null ? [] : wetAhead(state, car.entry);
  if (wetStints.length === 0 && fitted && !isDry(fitted)) {
    // Wet tires on a dry track: off at once, unless the player asked for them.
    const endLap = Math.min(setup.track.laps, lap + (stopping ? 6 : 1));
    wetStints.push({ compound: fitted, endLap });
  }
  return {
    lap,
    fitted,
    wear: stopping ? 0 : car.tireWear,
    used: car.compoundsUsed,
    wetStints,
  };
}

/**
 * A new plan from here to the flag, for the tires that are on the car. During a
 * stop, pass the tires being fitted, or null to let the strategist choose slicks.
 */
export function replan(
  state: RaceState,
  car: RaceCar,
  style: PlanStyle,
  fitting?: Compound | null,
): RacePlan {
  const { setup, lap } = state;
  const now = situationOf(state, car, fitting);
  const rng = rngFor(setup.seed, STREAM.replan, car.index, lap);
  return recommendPlans(setup.track, car.entry, rng, now)[style];
}

/** Puts a car on a plan the race has forced, and tells the player. */
function takeNewPlan(state: RaceState, car: RaceCar, plan: RacePlan): void {
  car.plan = plan;
  car.stint = 0;
  if (!car.isPlayer) return;
  const driverId = car.entry.driver.id;
  state.replans.push({ driverId, lap: state.lap, plan });
}

/** Sets the grid and hands out race plans. The race has not started yet. */
export function createRace(setup: RaceSetup): RaceState {
  const { seed, track, entries } = setup;
  const weather = createWeather(seed, track);
  const wetness = weather[0].wetness;

  const cars = entries.map((entry, index): RaceCar => {
    const plans = plansFor(setup, index, weather);
    const roll = rngFor(seed, STREAM.plan, index, 1)();
    const style: PlanStyle =
      roll < 0.65 ? "balanced" : roll < 0.85 ? "safe" : "aggressive";
    const isPlayer = setup.playerDriverIds?.includes(entry.driver.id) ?? false;
    let plan =
      setup.plans?.[entry.driver.id] ?? plans[isPlayer ? "balanced" : style];
    // A plan made for other weather is no use.
    if (!suits(plan.stints[0].compound, wetness)) plan = plans[plan.style];
    const { compound } = plan.stints[0];
    return {
      entry,
      index,
      isPlayer,
      grid: 0,
      position: 0,
      totalTime: 0,
      lapsCompleted: 0,
      form: gaussian(rngFor(seed, STREAM.form, index)) * tuning.dayForm,
      compound,
      tireAge: 0,
      tireWear: 0,
      compoundsUsed: [compound],
      plan,
      stint: 0,
      firstPlan: plan,
      pace: "hold",
      wounds: [],
      damage: 0,
      puncture: false,
      failureChance: 0,
      pitRequest: null,
      repairAsked: false,
      weatherCheck: -10,
      asked: {},
      refusedSecondTires: false,
      stops: [],
      lettingPast: false,
      staysBehindUntil: 0,
      retired: null,
    };
  });

  const qualifyingTime = new Map(
    cars.map((car) => {
      const luck = gaussian(rngFor(seed, STREAM.qualifying, car.index));
      const time =
        paceDeficit(car.entry, track, wetness) +
        car.form * 0.5 +
        luck * (0.1 + noise(car.entry)) * (1 + wetness * 2);
      return [car, time];
    }),
  );
  const order = cars.toSorted(
    (a, b) => qualifyingTime.get(a)! - qualifyingTime.get(b)!,
  );
  order.forEach((car, i) => {
    car.grid = i + 1;
    car.position = i + 1;
  });

  return {
    setup,
    lap: 0,
    order,
    cars,
    weather,
    safetyCarLaps: 0,
    pending: [],
    lastTeammateFight: -20,
    finished: false,
    laps: [],
    pitStops: [],
    incidents: [],
    conditions: [],
    safetyCars: [],
    duels: [],
    swaps: [],
    movedStops: [],
    answers: {},
    planned: {},
    caution: null,
    replans: [],
  };
}

/** A copy that can run on without touching the original. */
export function copyRace(state: RaceState): RaceState {
  const cars = state.cars.map((car) => ({
    ...car,
    compoundsUsed: [...car.compoundsUsed],
    stops: [...car.stops],
  }));
  const incidents = state.incidents.map((incident) => ({ ...incident }));
  return {
    ...state,
    cars,
    order: state.order.map((car) => cars[car.index]),
    incidents,
    pending: state.pending.map((i) => incidents.find((c) => c.id === i.id)!),
    laps: [...state.laps],
    pitStops: [...state.pitStops],
    conditions: [...state.conditions],
    safetyCars: [...state.safetyCars],
    duels: [...state.duels],
    swaps: [...state.swaps],
    movedStops: [...state.movedStops],
    replans: [...state.replans],
  };
}

/** What happened to a car during the current lap. */
interface LapOutcome {
  car: RaceCar;
  time: number;
  /** The part of it spent on a stop. */
  pit: number;
  pitted: boolean;
  /** Lost so much time that others simply drive past. */
  slow: boolean;
}

function addIncident(
  state: RaceState,
  kind: IncidentKind,
  cars: RaceCar[],
  cause: string,
  timeLost = 0,
): Incident {
  // Made from what happened, so that a lap run again gives the same ids.
  let id =
    state.lap * 10_000 + cars[0].index * 100 + INCIDENT_KINDS.indexOf(kind);
  while (state.incidents.some((i) => i.id === id)) id += 20;
  const incident: Incident = {
    id,
    lap: state.lap,
    kind,
    driverIds: cars.map((c) => c.entry.driver.id),
    cause,
    options: [],
    timeLost,
  };
  state.incidents.push(incident);
  return incident;
}

/** Asks the player, or answers at once with the advice for a rival. */
function askForDecision(
  state: RaceState,
  incident: Incident,
  car: RaceCar,
  options: DecisionOption[],
  bestOption: DecisionOption,
): void {
  // A weaker strategist gives bad advice more often.
  const rng = rngFor(state.setup.seed, STREAM.advice, incident.id, car.index);
  const wrong = rng() < (100 - car.entry.strategist) * 0.003;
  const others = options.filter((o) => o !== bestOption && o !== "retire");
  incident.options = options;
  incident.advice = wrong && others.length > 0 ? others[0] : bestOption;
  const answer = car.isPlayer ? state.answers[incident.id] : incident.advice;
  if (answer) decide(state, incident, answer);
  else state.pending.push(incident);
}

function decide(
  state: RaceState,
  incident: Incident,
  option: DecisionOption,
): void {
  incident.decision = option;
  const car = state.order.find(
    (c) => c.entry.driver.id === incident.driverIds[0],
  );
  if (!car) return;
  switch (option) {
    case "pit":
      car.pitRequest = incident.tires ?? "auto";
      if (incident.kind === "damage") car.repairAsked = true;
      break;
    case "retire":
      retire(car, incident.cause);
      state.order = state.order.filter((c) => c !== car);
      break;
    case "slow-down":
      addWound(car, { part: incident.part!, lap: incident.lap, loss: 1.2 });
      car.failureChance = 0.004;
      break;
    case "carry-on":
      if (incident.kind === "car-trouble") car.failureChance = 0.025;
      break;
    case "push":
      car.pace = "push";
      break;
    case "team-order":
      car.lettingPast = true;
      break;
    case "new-plan":
      followProposal(state, car, incident.proposal!);
      break;
    case "keep-plan":
      if (incident.proposal!.reason === "second-tires") {
        car.refusedSecondTires = true;
      }
      break;
    case "hold":
    case "let-race":
      break;
  }
}

/** The player agrees to a change of strategy, which starts on the next lap. */
function followProposal(
  state: RaceState,
  car: RaceCar,
  { reason, plan }: Proposal,
): void {
  const from = car.plan.stints[car.stint].endLap;
  const driverId = car.entry.driver.id;
  car.plan = plan;
  car.stint = 0;
  if (reason === "traffic") {
    const to = plan.stints[0].endLap;
    state.movedStops.push({ driverId, lap: state.lap + 1, from, to });
  } else {
    state.replans.push({ driverId, lap: state.lap, plan });
  }
}

function retire(car: RaceCar, reason: string): void {
  car.retired = reason;
}

const needsSecondCompound = (car: RaceCar) =>
  car.compoundsUsed.every((c) => isDry(c) && c === car.compoundsUsed[0]);

/** The car has reached the end of a stint, and it is not the last one. */
const stintIsOver = (state: RaceState, car: RaceCar) =>
  car.stint < car.plan.stints.length - 1 &&
  state.lap >= car.plan.stints[car.stint].endLap;

/** Wear at which a set of tires has to go, whatever the plan says. */
const WORN_OUT = 1.02;
/** The same on a plan of the player's own, who knows what they are doing. */
const WORN_OUT_ON_OWN_PLAN = 1.3;

function wantsStop(state: RaceState, car: RaceCar): boolean {
  const remaining = state.setup.track.laps - state.lap;
  if (remaining < 1) return false;
  if (car.pitRequest) return true;
  // The player has the last word on anything that is not in the plan.
  if (car.isPlayer) return stintIsOver(state, car);
  if (remaining === 1) return needsSecondCompound(car);
  if (car.tireWear > WORN_OUT && remaining >= 5) return true;
  return stintIsOver(state, car);
}

/** The current stint and those after it. */
export const planLeft = (car: RaceCar): Stint[] =>
  car.plan.stints.slice(car.stint);

/** Moves the end of the current stint, and keeps the rest of the plan. */
function moveNextStop(car: RaceCar, lap: number): void {
  const stints = car.plan.stints
    .map((stint, i) => (i === car.stint ? { ...stint, endLap: lap } : stint))
    .filter((stint, i) => i <= car.stint || stint.endLap > lap);
  car.plan = { ...car.plan, stints };
}

/** The track seems too wet for the slicks of the stop due on this lap. */
function shouldWait(state: RaceState, car: RaceCar): boolean {
  if (car.pitRequest || isDry(car.compound) || !stintIsOver(state, car)) {
    return false;
  }
  const wetness = expectTrack(state, car.entry, state.lap + 1);
  const next = car.plan.stints[car.stint + 1].compound;
  if (suits(next, wetness)) return false;
  return isDry(next) || suits(car.compound, wetness);
}

/** A track that dries later than forecast keeps cars on their wet tires. */
function waitForDryTrack(
  state: RaceState,
  /** The same with the lap about to be run as a guess. */
  guess: RaceState,
  car: RaceCar,
): void {
  if (!shouldWait(guess, car)) return;
  takeNewPlan(state, car, replan(guess, car, car.plan.style));
}

/** Percent. Rain this likely is worth waiting for. */
const WORTH_WAITING = 50;
/** Laps a crew stays out on dry tires for it. */
const LONGEST_WAIT = 4;

/**
 * With rain about to come, a stop for slicks may be one too many. Some rivals
 * gamble and stay out for it, as long as their tires hold.
 */
function waitForRain(state: RaceState, car: RaceCar): void {
  const { setup, lap, weather } = state;
  const next = car.plan.stints[car.stint + 1];
  if (!stintIsOver(state, car) || car.pitRequest || car.puncture) return;
  if (!next || !isDry(next.compound) || next.endLap - lap < 6) return;
  if (!isDry(car.compound) || weather[lap - 1].wetness > 0) return;
  const rain = rainAhead(setup, weather, lap - 1);
  if (!rain || rain.chance < WORTH_WAITING) return;
  const wait = (rain.from + rain.latest) / 2 - lap;
  const wear = wearPerLap(car.compound, setup.track, car.entry);
  if (wait > LONGEST_WAIT || car.tireWear + wear * 2 > 1) return;
  const nerve = rngFor(setup.seed, STREAM.gamble, car.index, car.stops.length);
  if (nerve() < 0.35 + car.entry.strategist / 250) moveNextStop(car, lap + 1);
}

/** Laps a stop can be put off or brought forward to stay out of traffic. */
const TRAFFIC_WINDOW = 3;
/** The same for the player's cars, as the player has the last word. */
const TRAFFIC_WINDOW_ASKED = 5;
/** Seconds it has to save. */
const WORTH_MOVING = 1;

/**
 * Shortly before a stop, the strategist looks at who the car would come out
 * behind, and picks a better lap if there is one. Tires that wear out in the
 * meantime count as well. Plans the player has edited stay as they are.
 * Returns the better lap, for a lap that is about to be run.
 */
function lapOutOfTraffic(
  state: RaceState,
  car: RaceCar,
  furthest: number,
  worth: number,
): number | null {
  const { setup, lap, weather } = state;
  const { track } = setup;
  const next = car.plan.stints[car.stint + 1];
  if (!next || car.plan.custom || car.pitRequest || car.puncture) return null;
  if (state.safetyCarLaps > 0 || weather[lap - 1].wetness > 0) return null;
  const stop = car.plan.stints[car.stint].endLap;
  if (stop < lap || stop - lap > furthest) return null;
  if (!isDry(car.compound) || !isDry(next.compound)) return null;

  const now = { lap: lap - 1, wear: car.tireWear };
  const dry = weather.map(() => 0);
  const traffic = trafficFor({ ...state, lap: lap - 1 }, car);
  const costAt = (endLap: number) => {
    const [first, ...rest] = planLeft(car);
    const stints = [{ ...first, endLap }, ...rest];
    const { seconds, wear } = estimatePlan(track, car.entry, stints, dry, now);
    // No help if the tires cannot get there, or the next ones to their stop.
    return wear[0] > 1 || wear[1] > 1.02
      ? Infinity
      : seconds + traffic(endLap, next.compound);
  };
  let best = { lap: stop, cost: costAt(stop) - worth };
  if (best.cost === Infinity) return null;
  const latest = Math.min(stop + furthest, next.endLap - 4);
  for (let n = lap + 1; n <= latest; n++) {
    const cost = n === stop ? Infinity : costAt(n);
    if (cost < best.cost) best = { lap: n, cost };
  }
  return best.lap === stop ? null : best.lap;
}

/** Rivals move their stops without asking anyone. */
function avoidTraffic(state: RaceState, car: RaceCar): void {
  const lap = lapOutOfTraffic(state, car, TRAFFIC_WINDOW, WORTH_MOVING);
  if (lap !== null) moveNextStop(car, lap);
}

/** The next tires in an edited plan still do for a stop on this lap. */
function keepsToOwnPlan(
  state: RaceState,
  car: RaceCar,
  wetness: number,
): boolean {
  const next = car.plan.stints[car.stint + 1];
  if (!car.plan.custom || !next || next.endLap <= state.lap) return false;
  const asked = car.pitRequest === next.compound;
  const free = !car.pitRequest || car.pitRequest === "auto";
  const fits =
    (car.pitRequest === "slicks" && isDry(next.compound)) ||
    (free && suits(next.compound, wetness));
  if (!asked && !fits) return false;
  const surface = isDry(next.compound) ? 0 : 0.5;
  const { track } = state.setup;
  const wear = wearPerLap(next.compound, track, car.entry, "hold", surface);
  return wear * (next.endLap - state.lap) <= 1;
}

/** Follows the plan if it still fits, or makes a new one around this stop. */
function chooseTires(state: RaceState, car: RaceCar): Compound {
  const { pitRequest, plan } = car;
  const wetness = expectTrack(state, car.entry, state.lap + 1);
  if (!pitRequest && stintIsOver(state, car)) {
    const { compound } = plan.stints[car.stint + 1];
    // The player has been asked about tires that do not suit the track.
    if (car.isPlayer || suits(compound, wetness)) {
      car.stint++;
      return compound;
    }
  }
  if (keepsToOwnPlan(state, car, wetness)) {
    moveNextStop(car, state.lap);
    car.stint++;
    return car.plan.stints[car.stint].compound;
  }
  const best = pitRequest === "slicks" ? "dry" : bestCompoundClass(wetness);
  const called =
    pitRequest && pitRequest !== "auto" && pitRequest !== "slicks"
      ? pitRequest
      : null;
  const fitting = called ?? (best === "dry" ? null : best);
  const next = replan(state, car, plan.style, fitting);
  takeNewPlan(state, car, next);
  return next.stints[0].compound;
}

/** The rest of a race with a stop on the lap about to be run. */
function planWithStop(state: RaceState, car: RaceCar): RacePlan {
  const copy: RaceCar = { ...car, pitRequest: "auto", isPlayer: false };
  chooseTires(state, copy);
  const first = { compound: car.compound, endLap: state.lap };
  return { ...copy.plan, stints: [first, ...planLeft(copy)] };
}

/** What a plan costs from the lap about to be run, on a dry track. */
function dryCost(state: RaceState, car: RaceCar, stints: Stint[]): number {
  const { setup, weather } = state;
  const done = { ...state, lap: state.lap - 1 };
  return timePlan(
    setup.track,
    car.entry,
    stints,
    weather.map(() => 0),
    { lap: done.lap, wear: car.tireWear, traffic: trafficFor(done, car) },
  );
}

/**
 * Something the strategist would do on the next lap that is not in the plan.
 * The player is asked about it first.
 */
function findProposal(state: RaceState, car: RaceCar): Proposal | null {
  if (car.pitRequest) return null;
  const { laps } = state.setup.track;
  if (laps - state.lap < 2) return null;
  const next = guessNextLap(state);
  const { lap } = next;
  const remaining = laps - lap;
  const wetness = expectTrack(next, car.entry, lap + 1);

  if (stintIsOver(next, car)) {
    if (shouldWait(next, car)) {
      const { plan } = car;
      if (!plan.custom) {
        const later = replan(next, car, plan.style);
        return { reason: "still-wet", plan: later };
      }
      const until = situationOf(next, car).wetStints.at(-1)?.endLap ?? 0;
      const copy = { ...car };
      moveNextStop(copy, Math.min(laps, Math.max(lap + 1, until)));
      const stints = planLeft(copy);
      return { reason: "still-wet", plan: { ...plan, stints } };
    }
    if (!suits(car.plan.stints[car.stint + 1].compound, wetness)) {
      return { reason: "wrong-tires", plan: planWithStop(next, car) };
    }
  } else if (remaining === 1 && needsSecondCompound(car)) {
    return { reason: "second-tires", plan: planWithStop(next, car) };
  }
  // The rest can wait if there is something else to decide.
  const { id } = car.entry.driver;
  if (state.pending.some((i) => i.driverIds[0] === id)) return null;

  const stops = car.stops.length;
  const limit = car.plan.custom ? WORN_OUT_ON_OWN_PLAN : WORN_OUT;
  if (
    car.tireWear > limit &&
    remaining >= 5 &&
    !stintIsOver(next, car) &&
    car.asked["worn-tires"] !== stops
  ) {
    const plan = planWithStop(next, car);
    const helps =
      state.weather[state.lap].wetness > 0 ||
      dryCost(next, car, plan.stints) < dryCost(next, car, planLeft(car));
    if (helps) return { reason: "worn-tires", plan };
  }

  if (car.asked.traffic === stops) return null;
  const better = lapOutOfTraffic(next, car, TRAFFIC_WINDOW_ASKED, WORTH_MOVING);
  // Who is in the way gets clearer with time, so it asks at the last moment.
  if (better === null || (better !== lap && !stintIsOver(next, car))) {
    return null;
  }
  const copy = { ...car };
  moveNextStop(copy, better);
  return { reason: "traffic", plan: { ...copy.plan, stints: planLeft(copy) } };
}

/** Puts a change of strategy to the player. Returns whether there is one. */
function proposePlan(state: RaceState, car: RaceCar): boolean {
  const proposal = findProposal(state, car);
  if (!proposal) return false;
  car.asked = { ...car.asked, [proposal.reason]: car.stops.length };
  const incident = addIncident(state, "strategy", [car], "Strategy");
  incident.proposal = proposal;
  incident.options = ["new-plan", "keep-plan"];
  incident.advice = "new-plan";
  const answer = state.answers[incident.id];
  if (answer) decide(state, incident, answer);
  else state.pending.push(incident);
  return true;
}

/** Changes the tires and returns the seconds lost. */
function pitStop(state: RaceState, car: RaceCar, safetyCar: boolean): number {
  const { seed, track } = state.setup;
  const rng = rngFor(seed, STREAM.pitStop, car.index, state.lap);
  const weakness = 100 - car.entry.pitCrew;
  const { faster = 0, errors = 1 } = car.entry.practiced ?? {};
  const error = rng() < (0.015 + weakness * 0.0012) * tuning.slowStops * errors;
  const lapsLeft = track.laps - state.lap;
  const fixing = car.repairAsked || isWorthwhile(car.wounds, lapsLeft);
  const repairTime = fixing ? possibleRepair(car.wounds).seconds : 0;
  const stopTime =
    2.1 +
    weakness * 0.012 -
    faster +
    Math.abs(gaussian(rng)) * 0.3 +
    (error ? 3 + rng() * 9 : 0) +
    repairTime;
  const timeLost =
    track.pitLoss * (safetyCar ? tuning.cheapStop : 1) + stopTime;
  const to = chooseTires(state, car);

  state.pitStops.push({
    driverId: car.entry.driver.id,
    lap: state.lap,
    from: car.compound,
    to,
    stopTime,
    timeLost,
    error,
    placesLost: 0,
    repairs: fixing ? repair(car) : [],
  });
  car.compound = to;
  car.compoundsUsed.push(to);
  car.tireAge = 0;
  car.tireWear = 0;
  car.repairAsked = false;
  car.puncture = false;
  car.pitRequest = null;
  car.stops.push(state.lap);

  if (error) {
    const incident = addIncident(state, "slow-stop", [car], "Slow pit stop");
    incident.timeLost = stopTime - repairTime - 2.5;
    askForDecision(state, incident, car, ["push", "hold"], "hold");
  }
  return timeLost;
}

/** Rolls for mistakes and failures. Returns the seconds lost this lap. */
function rollEvents(state: RaceState, car: RaceCar): number {
  const { seed, track } = state.setup;
  const { entry } = car;
  const rng = rngFor(seed, STREAM.events, car.index, state.lap);
  // Always draw the same rolls, so one car's choices do not shift its luck.
  const [mistake, outcome, failure, severity, puncture, size] = [
    rng(),
    rng(),
    rng(),
    rng(),
    rng(),
    rng(),
  ];
  const { wetness } = state.weather[state.lap];
  const onWrongTires = isDry(car.compound) && wetness > 0.2;

  const breakdownChance =
    ((0.015 + (100 - entry.car.reliability) * 0.003) / track.laps) *
      PACE_RISK[car.pace] *
      tuning.breakdowns +
    car.failureChance;
  if (failure < breakdownChance) {
    if (severity < 0.5 || car.failureChance > 0) {
      const part = size < 0.6 ? "Engine failure" : "Gearbox failure";
      addIncident(state, "breakdown", [car], part);
      retire(car, part);
      return track.baseLap * 0.5;
    }
    const cause = size < 0.6 ? "Engine losing power" : "Gearbox trouble";
    const incident = addIncident(state, "car-trouble", [car], cause);
    incident.part = size < 0.6 ? "engine" : "gearbox";
    const lapsLeft = track.laps - state.lap;
    askForDecision(
      state,
      incident,
      car,
      ["slow-down", "carry-on", "retire"],
      lapsLeft <= 5 ? "carry-on" : "slow-down",
    );
    return 0;
  }

  const mistakeChance =
    0.002 *
    (0.5 + (100 - entry.driver.ratings.consistency) / 20) *
    PACE_RISK[car.pace] *
    (1 + wetness * 4 + (onWrongTires ? 5 : 0)) *
    (state.lap === 1 ? 5 : 1) *
    (isLow(entry.morale) ? 1.3 : 1) *
    tuning.mistakes;
  if (mistake < mistakeChance) {
    const cause = MISTAKES[state.lap === 1 ? 0 : 1];
    if (outcome < track.safetyCarChance * tuning.crashShare) {
      addIncident(state, "crash", [car], cause);
      retire(car, "Crash");
      return track.baseLap * 0.5;
    }
    if (outcome < 0.25 + track.safetyCarChance * tuning.crashShare) {
      return damageCar(state, car, cause, size);
    }
    const lost = 3 + size * 9;
    addIncident(state, "spin", [car], cause, lost);
    return lost;
  }

  const punctureChance =
    (0.00025 + Math.max(0, car.tireWear - 0.85) * 0.01) * tuning.punctures;
  if (!car.puncture && puncture < punctureChance) {
    car.puncture = true;
    const lost = 6 + size * 12;
    const cause = car.tireWear > 0.85 ? WORN_TIRES : "Debris";
    const incident = addIncident(state, "puncture", [car], cause, lost);
    const lapsLeft = track.laps - state.lap;
    askForDecision(
      state,
      incident,
      car,
      ["pit", "carry-on", "retire"],
      lapsLeft <= 2 ? "carry-on" : "pit",
    );
    return lost;
  }
  return 0;
}

function damageCar(
  state: RaceState,
  car: RaceCar,
  cause: string,
  size: number,
): number {
  const { seed, track } = state.setup;
  const loss = 0.3 + size * 1.2;
  const rng = rngFor(seed, STREAM.damage, car.index, state.lap);
  const part = partFor(rng());
  const lost = 2 + size * 6;
  addWound(car, { part, lap: state.lap, loss });
  const incident = addIncident(state, "damage", [car], cause, lost);
  incident.part = part;
  const lapsLeft = track.laps - state.lap;
  const { perLap, seconds } = possibleRepair(car.wounds);
  const worthFixing = perLap * lapsLeft > track.pitLoss + 3 + seconds;
  askForDecision(
    state,
    incident,
    car,
    ["pit", "carry-on", "retire"],
    worthFixing ? "pit" : "carry-on",
  );
  return lost;
}

function racingLap(
  state: RaceState,
  car: RaceCar,
  cheapStop: boolean,
): LapOutcome {
  const { seed, track } = state.setup;
  const { wetness } = state.weather[state.lap];
  const rng = rngFor(seed, STREAM.pace, car.index, state.lap);
  const scale = track.baseLap / 90;

  let time =
    track.baseLap +
    paceDeficit(car.entry, track, wetness) +
    scale *
      (wearPenalty(car.tireWear) +
        compoundPenalty(car.compound, wetness) +
        wetness * 9 +
        (track.laps - state.lap) * 0.05) +
    paceTime(car.pace) +
    car.form +
    car.damage +
    gaussian(rng) * noise(car.entry) * (1 + wetness);
  if (car.puncture) time += 7;
  // Standing start: grid slot, then a good or bad launch.
  if (state.lap === 1) time += 4 + car.grid * 0.22 + gaussian(rng) * 0.5;

  const hadPuncture = car.puncture;
  const lost = rollEvents(state, car);
  if (hadPuncture && !car.retired && rng() < 0.12) {
    addIncident(state, "breakdown", [car], "Tire failure");
    retire(car, "Tire failure");
  }

  const pitted = !car.retired && wantsStop(state, car);
  const wear = wearPerLap(car.compound, track, car.entry, car.pace, wetness);
  const pit = pitted ? pitStop(state, car, cheapStop) : 0;
  if (!pitted) {
    car.tireWear += wear;
    car.tireAge++;
  }
  return {
    car,
    time: time + lost + pit,
    pit,
    pitted,
    slow: lost > 2.5 || hadPuncture,
  };
}

/** The front driver has been told to move over, and the teammate is there. */
const letsPast = (front: LapOutcome, rear: LapOutcome): boolean =>
  front.car.lettingPast &&
  !rear.pitted &&
  !rear.slow &&
  rear.car.totalTime - front.car.totalTime <= SWAP_GAP;

/** Notes who has let their teammate through, and drops orders out of date. */
function settleSwaps(state: RaceState, pitted: Set<RaceCar>): void {
  for (const car of state.cars) {
    if (!car.lettingPast) continue;
    const mate = state.order.find(
      (c) => c !== car && c.entry.teamId === car.entry.teamId,
    );
    if (!car.retired && mate && mate.position > car.position) continue;
    car.lettingPast = false;
    if (car.retired || !mate || pitted.has(car)) continue;
    car.staysBehindUntil = state.lap + SWAP_HOLDS;
    state.swaps.push({
      lap: state.lap,
      driverId: car.entry.driver.id,
      teammateId: mate.entry.driver.id,
    });
  }
}

/** Lets cars pass where they can, and holds them up where they cannot. */
function resolvePasses(state: RaceState, outcomes: LapOutcome[]): LapOutcome[] {
  const { seed, track } = state.setup;
  const total = (o: LapOutcome) => o.car.totalTime + o.time;
  const result: LapOutcome[] = [];

  for (const attacker of outcomes) {
    const rng = rngFor(seed, STREAM.overtake, attacker.car.index, state.lap);
    let slot = result.length;
    let gaveWay: LapOutcome | null = null;
    while (slot > 0) {
      const defender = result[slot - 1];
      const teammates = defender.car.entry.teamId === attacker.car.entry.teamId;
      const troubled = defender.pitted || defender.slow;
      if (teammates && letsPast(defender, attacker)) {
        gaveWay = defender;
        slot--;
        continue;
      }
      if (total(attacker) >= total(defender)) break;
      const holdsBack = teammates && attacker.car.staysBehindUntil >= state.lap;
      const advantage = defender.time - attacker.time;
      const { driver } = attacker.car.entry;
      const rival = defender.car.entry.driver;
      const chance =
        state.lap === 1
          ? 0.4
          : passChance(
              track,
              advantage,
              driver.ratings.racecraft - rival.ratings.racecraft,
            ) * (defender.car.pace === "defend" ? DEFENDED : 1);
      const passed = troubled || (rng() < chance && !holdsBack);
      if (!troubled && !teammates && !attacker.slow && state.lap > 1) {
        state.duels.push({
          lap: state.lap,
          attackerId: driver.id,
          defenderId: rival.id,
          passed,
          chance: Math.min(1, chance),
        });
      }
      if (passed) {
        slot--;
        continue;
      }
      attacker.time =
        total(defender) + 0.3 + rng() * 0.5 - attacker.car.totalTime;
      if (rng() < contactChance(driver.ratings.racecraft)) {
        attacker.time += damageCar(
          state,
          attacker.car,
          `${CONTACT} ${rival.name}`,
          rng(),
        );
      }
      break;
    }
    if (gaveWay) {
      // Lifts off until the teammate is through, however quick they both are.
      const behind = Math.min(total(attacker) + 0.4, total(gaveWay) + 4);
      gaveWay.time += Math.max(0, behind - total(gaveWay));
    }
    result.splice(slot, 0, attacker);
  }
  // Late time losses can leave neighbours a fraction out of order.
  return result.sort((a, b) => total(a) - total(b));
}

/**
 * Everyone slows down and closes up behind the leader. Nobody passes, other
 * than cars that go into the pits.
 */
function safetyCarLap(state: RaceState): LapOutcome[] {
  const { track } = state.setup;
  const start = state.order[0]?.totalTime ?? 0;
  const outcomes = state.order.map((car, i): LapOutcome => {
    const lapsDown = Math.floor((car.totalTime - start) / track.baseLap);
    const target = start + track.baseLap * (1.35 + lapsDown) + 0.9 * i;
    const time = Math.max(track.baseLap * 1.12, target - car.totalTime);
    const pitted = wantsStop(state, car);
    const pit = pitted ? pitStop(state, car, true) : 0;
    if (!pitted) {
      car.tireAge++;
      car.tireWear += wearPerLap(car.compound, track, car.entry, "save") * 0.4;
    }
    return { car, time: time + pit, pit, pitted, slow: false };
  });
  return outcomes.sort(
    (a, b) => a.car.totalTime + a.time - (b.car.totalTime + b.time),
  );
}

/**
 * The safety car comes out as the leader ends the lap. The cars behind are
 * still on it, so from there they keep the order they are in on the road.
 */
function holdOrder(state: RaceState, outcomes: LapOutcome[]): LapOutcome[] {
  const total = (o: LapOutcome) => o.car.totalTime + o.time;
  const now = total(outcomes[0]);
  const shareOf = ({ car, time, pit }: LapOutcome) => {
    const since = now - car.totalTime;
    // Below 0 for lapped cars yet to start this lap, whatever its time will be.
    return since / (since < 0 ? state.setup.track.baseLap : time - pit);
  };
  state.caution = {
    time: now,
    shares: Object.fromEntries(
      outcomes.map((o) => [o.car.entry.driver.id, shareOf(o)]),
    ),
  };
  for (const outcome of outcomes) {
    if (!outcome.pitted || shareOf(outcome) >= PIT_ENTRY) continue;
    // This car gets to the pits with the safety car already out.
    const { id } = outcome.car.entry.driver;
    const i = state.pitStops.findLastIndex((s) => s.driverId === id);
    const stop = state.pitStops[i];
    const timeLost =
      state.setup.track.pitLoss * tuning.cheapStop + stop.stopTime;
    outcome.time += timeLost - stop.timeLost;
    outcome.pit = timeLost;
    state.pitStops[i] = { ...stop, timeLost };
  }
  const onTheRoad = outcomes
    .map((outcome) => ({ outcome, share: shareOf(outcome) }))
    .sort((a, b) => b.share - a.share)
    .map(({ outcome }) => outcome);
  let last = -Infinity;
  for (const outcome of onTheRoad) {
    const { car, pit } = outcome;
    // Where the car would be without its stop, as it holds up others until then.
    const arrives = Math.max(total(outcome) - pit, last + 0.3);
    outcome.time = arrives + pit - car.totalTime;
    last = arrives;
  }
  return onTheRoad.sort((a, b) => total(a) - total(b));
}

/**
 * Decides whether the safety car comes out, and why. A crash always brings it
 * out. A car that broke down or debris on the track may do so.
 */
function checkSafetyCar(state: RaceState, stopped: RaceCar[]): boolean {
  const { seed, track } = state.setup;
  if (state.safetyCarLaps > 0 || state.lap >= track.laps - 1) return false;
  const rng = rngFor(seed, STREAM.safetyCar, state.lap);
  const likely = (share: number) => rng() < track.safetyCarChance * share;

  const findReason = (): Omit<SafetyCarCall, "lap"> | null => {
    const crashed = stopped.find((car) => car.retired === "Crash");
    if (crashed) return { reason: "crash", driverId: crashed.entry.driver.id };
    const broken = stopped.find(() => likely(0.3));
    if (broken) {
      return { reason: "breakdown", driverId: broken.entry.driver.id };
    }
    const shed = state.incidents.find(
      ({ kind, lap }) =>
        lap === state.lap &&
        (kind === "damage" || kind === "puncture") &&
        likely(0.12),
    );
    if (shed) return { reason: "debris", driverId: shed.driverIds[0] };
    // Something always turns up in the end, whoever lost it.
    return likely(0.1 / track.laps)
      ? { reason: "debris", driverId: null }
      : null;
  };
  const found = findReason();
  if (!found) return false;
  state.safetyCars.push({ lap: state.lap, ...found });
  // Debris is quicker to clear than a car.
  const laps = found.reason === "debris" ? 2 : 3;
  state.safetyCarLaps = laps + Math.floor(rng() * 3);
  return true;
}

/** The strategist looks ahead to the next lap and may suggest a stop. */
function reviewStrategy(
  state: RaceState,
  car: RaceCar,
  safetyCarCalled: boolean,
): void {
  const { seed, track } = state.setup;
  const remaining = track.laps - state.lap;
  if (car.isPlayer && proposePlan(state, car)) return;
  if (remaining < 3 || car.pitRequest || car.stops.at(-1) === state.lap) return;
  if (state.pending.some((i) => i.driverIds[0] === car.entry.driver.id)) return;

  // Nobody knows the next laps, so this goes by the sky and the track as the
  // crew sees them. Worn tires make a change of tires more tempting.
  const wetness = expectTrack(state, car.entry, state.lap + 2);
  const rain = rainNow(state.weather[state.lap]);
  const best = bestCompoundClass(wetness);
  const suits = best === "dry" ? isDry(car.compound) : best === car.compound;
  if (!suits) {
    const target = best === "dry" ? "medium" : best;
    let gain = 0;
    let surface = wetness;
    const wearing = wearPerLap(car.compound, track, car.entry);
    for (let lap = 0; lap < Math.min(remaining, 15); lap++) {
      const lost = compoundPenalty(car.compound, surface);
      gain += Math.max(0, lost - compoundPenalty(target, surface));
      const wear = Math.min(1.2, car.tireWear + wearing * lap);
      gain += Math.max(0, wearPenalty(wear) - wearPenalty(wearing * lap));
      // Slicks that are too early on a drying track soon come good.
      if (best !== "dry") surface = nextWetness(surface, rain);
    }
    const cost =
      track.pitLoss * (state.safetyCarLaps > 0 ? tuning.cheapStop : 1) + 4;
    const notices =
      rngFor(seed, STREAM.reaction, car.index, state.lap)() <
      0.25 + car.entry.strategist / 180;
    // Some crews jump at the first drops, and others want to see more first.
    const nerve = car.isPlayer
      ? 1
      : 0.6 + rngFor(seed, STREAM.gamble, car.index)() * 2;
    if (gain > cost * nerve && notices) {
      const tires = best === "dry" ? "slicks" : best;
      if (!car.isPlayer) {
        car.pitRequest = tires;
      } else if (state.lap - car.weatherCheck >= 4) {
        car.weatherCheck = state.lap;
        const drying = best === "dry" || car.compound === "wet";
        const cause = drying ? "Track is drying" : "Rain";
        const incident = addIncident(state, "weather-change", [car], cause);
        incident.tires = tires;
        askForDecision(state, incident, car, ["pit", "hold"], "pit");
      }
      return;
    }
  }

  if (!safetyCarCalled) return;
  // Rivals on wet tires only stop for the weather.
  if (!car.isPlayer && (!isDry(car.compound) || best !== "dry")) return;
  const stopStillDue =
    needsSecondCompound(car) || car.stint < car.plan.stints.length - 1;
  const worthIt =
    remaining > 5 && car.tireWear > 0.3 && (stopStillDue || car.tireWear > 0.6);
  if (car.isPlayer) {
    const incident = addIncident(state, "safety-car", [car], "Safety car");
    askForDecision(
      state,
      incident,
      car,
      ["pit", "hold"],
      worthIt ? "pit" : "hold",
    );
  } else if (worthIt) {
    car.pitRequest = "auto";
  }
}

function checkTeammates(state: RaceState): void {
  if (state.lap - state.lastTeammateFight < 20 || state.lap < 3) return;
  if (state.safetyCarLaps > 0) return;
  const i = state.order.findIndex(
    (car, n) => car.isPlayer && state.order[n + 1]?.isPlayer,
  );
  if (i < 0) return;
  const [front, rear] = [state.order[i], state.order[i + 1]];
  if (rear.totalTime - front.totalTime > 1) return;
  state.lastTeammateFight = state.lap;
  const incident = addIncident(
    state,
    "teammates-fighting",
    [front, rear],
    "Close pace",
  );
  const fresher = front.tireWear - rear.tireWear > 0.25;
  askForDecision(
    state,
    incident,
    front,
    ["let-race", "team-order"],
    fresher ? "team-order" : "let-race",
  );
}

/**
 * Runs one lap and updates the state in place. Pending incidents without an
 * answer in the commands follow the advice.
 */
export function advanceLap(
  state: RaceState,
  commands: RaceCommands = {},
): RaceState {
  if (state.finished) return state;
  const { track } = state.setup;

  for (const incident of state.pending) {
    const answer = commands.decisions?.[incident.id];
    const option =
      answer && incident.options.includes(answer) ? answer : incident.advice!;
    decide(state, incident, option);
  }
  state.pending = [];
  state.answers = commands.decisions ?? {};
  state.caution = null;

  for (const car of state.order) {
    const { id } = car.entry.driver;
    car.pace = commands.pace?.[id] ?? car.pace;
    car.pitRequest = commands.pit?.[id] ?? car.pitRequest;
    car.lettingPast = commands.letPast?.[id] ?? car.lettingPast;
    const style = commands.plan?.[id];
    if (style) {
      car.plan = replan(state, car, style);
      car.stint = 0;
    }
    const stints = commands.stints?.[id];
    if (stints) {
      car.plan = { style: car.plan.style, stints, custom: true };
      car.stint = 0;
    }
  }

  const guess = guessNextLap(state);
  state.lap++;
  for (const car of state.order) {
    if (car.isPlayer) continue;
    waitForDryTrack(state, guess, car);
    avoidTraffic(state, car);
    waitForRain(state, car);
  }
  state.planned = Object.fromEntries(
    state.order
      .filter((car) => car.isPlayer)
      .map((car) => [car.entry.driver.id, planLeft(car)]),
  );
  const safetyCar = state.safetyCarLaps > 0;
  const onSlicks = state.order.filter((car) => isDry(car.compound)).length;
  const firstStop = state.pitStops.length;
  const before = new Map(
    state.order.map((c) => [c.entry.driver.id, c.position]),
  );

  let outcomes: LapOutcome[];
  let called = false;
  if (safetyCar) {
    outcomes = safetyCarLap(state);
    state.safetyCarLaps--;
  } else {
    const all = state.order.map((car) =>
      racingLap(
        state,
        car,
        commands.cheapStop?.includes(car.entry.driver.id) ?? false,
      ),
    );
    const stopped = all.filter((o) => o.car.retired).map((o) => o.car);
    for (const { car, time } of all) if (car.retired) car.totalTime += time;
    outcomes = resolvePasses(
      state,
      all.filter((o) => !o.car.retired),
    );
    called = outcomes.length > 0 && checkSafetyCar(state, stopped);
    if (called) outcomes = holdOrder(state, outcomes);
  }

  state.order = outcomes.map((o) => o.car);
  const leaderTime =
    outcomes[0] && outcomes[0].car.totalTime + outcomes[0].time;
  outcomes.forEach(({ car, time }, i) => {
    car.totalTime += time;
    car.position = i + 1;
    car.lapsCompleted = state.lap;
    state.laps.push({
      driverId: car.entry.driver.id,
      lap: state.lap,
      time,
      position: car.position,
      gapToLeader: car.totalTime - leaderTime,
      gapAhead: i === 0 ? 0 : car.totalTime - state.order[i - 1].totalTime,
      compound: car.compound,
      tireAge: car.tireAge,
      tireWear: car.tireWear,
      pace: car.pace,
    });
  });
  const pitted = new Set(outcomes.filter((o) => o.pitted).map((o) => o.car));
  settleSwaps(state, pitted);
  for (const stop of state.pitStops.slice(firstStop)) {
    const now = state.order.findIndex(
      (c) => c.entry.driver.id === stop.driverId,
    );
    stop.placesLost = Math.max(0, now + 1 - before.get(stop.driverId)!);
  }
  state.conditions.push({
    lap: state.lap,
    ...state.weather[state.lap],
    safetyCar,
    mixed: !safetyCar && onSlicks > 0 && onSlicks < state.order.length,
  });

  if (state.lap >= track.laps || state.order.length === 0) {
    state.finished = true;
    // Nothing is left to decide once the flag is out.
    for (const incident of state.pending) incident.decision = incident.advice;
    state.pending = [];
    return state;
  }
  for (const car of state.order) reviewStrategy(state, car, called);
  checkTeammates(state);
  return state;
}

/** What the results say about a car that broke the rules. */
export const DISQUALIFIED = "Disqualified";

/** Finished a dry race on one kind of tires, after the player chose to. */
export const isDisqualified = (car: RaceCar): boolean =>
  car.refusedSecondTires && !car.retired && needsSecondCompound(car);

/** Turns a finished race into the tables used by the reports. */
export function createReport(state: RaceState): RaceReport {
  if (!state.finished) throw new Error("The race is still running.");
  const { track, seed } = state.setup;
  const winnerTime = state.order[0]?.totalTime ?? Infinity;

  // Lapped cars stop at the end of the lap they are on when the winner finishes.
  const finish = new Map(
    state.cars.map((car) => [
      car.entry.driver.id,
      { laps: 0, time: 0, best: null as number | null },
    ]),
  );
  const laps = state.laps.filter((row) => {
    const total = finish.get(row.driverId)!;
    if (total.time >= winnerTime) return false;
    total.laps = row.lap;
    total.time += row.time;
    total.best = Math.min(total.best ?? Infinity, row.time);
    return true;
  });

  const retired = (car: RaceCar) =>
    car.retired !== null && finish.get(car.entry.driver.id)!.time < winnerTime;
  const isOut = (car: RaceCar) => retired(car) || isDisqualified(car);
  const ranked = state.cars.toSorted((a, b) => {
    const [x, y] = [a, b].map((c) => finish.get(c.entry.driver.id)!);
    return (
      Number(isDisqualified(a)) - Number(isDisqualified(b)) ||
      Number(retired(a)) - Number(retired(b)) ||
      y.laps - x.laps ||
      x.time - y.time
    );
  });
  const lapsOf = (driverId: string) => finish.get(driverId)!.laps;
  const pitStops = state.pitStops.filter((s) => s.lap <= lapsOf(s.driverId));
  const out = new Set(ranked.filter(isOut).map((c) => c.entry.driver.id));

  const results = ranked.map((car, i): ResultRow => {
    const { id } = car.entry.driver;
    const total = finish.get(id)!;
    const noResult = out.has(id);
    return {
      position: i + 1,
      driverId: id,
      teamId: car.entry.teamId,
      grid: car.grid,
      lapsCompleted: total.laps,
      totalTime: total.time,
      gap: noResult ? 0 : total.time - winnerTime,
      lapsDown: track.laps - total.laps,
      fastestLap: total.best,
      stops: pitStops.filter((s) => s.driverId === id).length,
      points: noResult ? 0 : (POINTS[i] ?? 0),
      retired: noResult ? (car.retired ?? DISQUALIFIED) : null,
    };
  });

  return {
    trackId: track.id,
    seed,
    results,
    laps,
    pitStops,
    incidents: state.incidents.filter(
      ({ lap, driverIds: [id] }) => out.has(id) || lap <= lapsOf(id),
    ),
    conditions: state.conditions,
    safetyCars: state.safetyCars,
    strategy: state.cars.map((car) => ({
      driverId: car.entry.driver.id,
      style: car.firstPlan.style,
      plannedStops: car.firstPlan.stints.slice(0, -1).map((s) => s.endLap),
      actualStops: car.stops.filter(
        (lap) => lap <= lapsOf(car.entry.driver.id),
      ),
    })),
    ratings: state.cars.map(({ entry }) => ({
      driverId: entry.driver.id,
      teamId: entry.teamId,
      car: { ...entry.car },
      driver: { ...entry.driver.ratings },
      raceEngineer: entry.raceEngineer,
      morale: entry.morale,
    })),
    duels: state.duels.filter(
      ({ lap, attackerId, defenderId }) =>
        lap <= lapsOf(attackerId) && lap <= lapsOf(defenderId),
    ),
  };
}

/** Runs a whole race. Without commands, every decision follows the advice. */
export function simulateRace(
  setup: RaceSetup,
  commandsFor?: (state: RaceState) => RaceCommands,
): RaceReport {
  const state = createRace(setup);
  while (!state.finished) advanceLap(state, commandsFor?.(state));
  return createReport(state);
}
