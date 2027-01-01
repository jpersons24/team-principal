import type { DecisionOption, Incident } from "../sim/race-types.ts";
import { trafficFor } from "../sim/race.ts";
import { possibleRepair } from "../sim/repairs.ts";
import { isLegal, timePlan } from "../sim/strategy.ts";
import { ALL_COMPOUNDS } from "../sim/tires.ts";
import type { Compound, Stint } from "../sim/types.ts";
import { asSeen, isUnsettled } from "./conditions.ts";
import {
  answer,
  callIn,
  carOf,
  currentPlan,
  planStart,
  tryOut,
  underSafetyCar,
  type LiveRace,
} from "./race-day.ts";
import { raceForecast } from "./weather-outlook.ts";

// What each way to settle a question of strategy leads to. An order is tried on
// a copy of the race, so what is shown is what the driver goes on to do.

/**
 * Fewer seconds than this are too close to call. With rain about or a damp
 * track, every estimate is rough.
 */
export const closeCall = (race: LiveRace): number =>
  isUnsettled(race) ? 5 : 1;

/** Seconds a lap that a flat tire costs. */
const FLAT_TIRE = 7;

/** The rest of a driver's race after one of the choices. */
export interface Outlook {
  /** From the tires that are on the car now. */
  plan: Stint[];
  /** The tires that go on at the stop this is about, or null to stay out. */
  fits: Compound | null;
  /** Seconds gained on the best other choice, or lost to it if below 0. */
  gain: number;
  /** It leaves out the second kind of tires that a dry race needs. */
  illegal: boolean;
}

/** Weighs up plans against each other. The first lap they differ on is `lap`. */
function compare(
  race: LiveRace,
  driverId: string,
  plans: Stint[][],
  lap: number,
): Outlook[] {
  const { state, past } = race;
  const { track } = state.setup;
  const before = past.get(lap)?.before ?? state;
  const car = before.cars[carOf(race, driverId).index];
  // What broke on the latest lap is known once the race waits for an answer.
  const { wounds, puncture } =
    race.clock >= race.lapEnd ? carOf(race, driverId) : car;
  const saves = underSafetyCar(race) ? track.pitLoss / 2 : 0;
  const { wetness } = raceForecast(asSeen(race));
  const now = {
    lap: lap - 1,
    wear: car.tireWear,
    traffic: trafficFor(before, car, saves),
    repair: possibleRepair(wounds),
  };
  const options = plans.map((all) => {
    const plan = all.filter((stint) => stint.endLap >= lap);
    const flat = puncture ? FLAT_TIRE * (plan[0].endLap - lap + 1) : 0;
    return {
      plan,
      seconds: timePlan(track, car.entry, plan, wetness, now, saves) + flat,
      illegal: !isLegal(
        plan.map((stint) => stint.compound),
        car.compoundsUsed,
      ),
    };
  });
  return options.map(({ plan, seconds, illegal }, i) => {
    const others = options.filter((_, n) => n !== i);
    const legal = others.filter((o) => !o.illegal);
    const rivals = legal.length > 0 ? legal : others;
    return {
      plan,
      fits: plan.length > 1 && plan[0].endLap === lap ? plan[1].compound : null,
      gain: Math.min(...rivals.map((o) => o.seconds)) - seconds,
      illegal,
    };
  });
}

/** The choice to advise: the quickest that keeps to the rules. */
export const quickest = (outlooks: Outlook[]): Outlook =>
  outlooks.toSorted(
    (a, b) => Number(a.illegal) - Number(b.illegal) || b.gain - a.gain,
  )[0];

/** Answers that leave the driver racing on, with a strategy to look at. */
const STRATEGIC: DecisionOption[] = [
  "pit",
  "hold",
  "carry-on",
  "new-plan",
  "keep-plan",
];
const ABOUT_STOPS: Incident["kind"][] = [
  "damage",
  "puncture",
  "safety-car",
  "weather-change",
  "strategy",
];

/** What each answer to an incident leads to, for those about a stop. */
export function weighAnswers(
  race: LiveRace,
  incident: Incident,
): Map<DecisionOption, Outlook> {
  if (!ABOUT_STOPS.includes(incident.kind)) return new Map();
  const [id] = incident.driverIds;
  const options = incident.options.filter((o) => STRATEGIC.includes(o));
  const plans = options.map((option) =>
    currentPlan(
      tryOut(race, (copy) => answer(copy, incident.id, option)),
      id,
    ),
  );
  // A change of plan starts on the next lap, wherever the car is now.
  const lap =
    incident.kind === "strategy"
      ? race.state.lap + 1
      : firstLap(race, id, plans);
  const outlooks = compare(race, id, plans, lap);
  return new Map(options.map((option, i) => [option, outlooks[i]]));
}

/** The first lap on which any of these plans can still make a difference. */
const firstLap = (race: LiveRace, driverId: string, plans: Stint[][]) =>
  Math.min(planStart(race, driverId).lap, ...plans.map(([s]) => s.endLap));

export interface Call {
  tires: Compound;
  outlook: Outlook;
}

/**
 * A stop now for the tires the player wants, against staying on the current
 * plan. If other tires are clearly quicker, a stop for those is weighed as well.
 */
export function weighCall(
  race: LiveRace,
  driverId: string,
  tires: Compound,
): { stay: Outlook; wanted: Outlook; better: Call | null } {
  const stay = currentPlan(race, driverId);
  const stops = ALL_COMPOUNDS.map((compound) => ({
    tires: compound,
    plan: currentPlan(
      tryOut(race, (copy) => callIn(copy, driverId, compound)),
      driverId,
    ),
  }));
  const wanted = stops.find((s) => s.tires === tires)!;
  const lap = firstLap(race, driverId, [stay, ...stops.map((s) => s.plan)]);
  const weigh = (plans: Stint[][]) => compare(race, driverId, plans, lap);

  const among = weigh(stops.map((s) => s.plan));
  const best = stops[among.indexOf(quickest(among))];
  const [, gain] = weigh([wanted.plan, best.plan]);
  if (best === wanted || gain.gain < closeCall(race)) {
    const [a, b] = weigh([stay, wanted.plan]);
    return { stay: a, wanted: b, better: null };
  }
  const [a, b, c] = weigh([stay, wanted.plan, best.plan]);
  return { stay: a, wanted: b, better: { tires: best.tires, outlook: c } };
}
