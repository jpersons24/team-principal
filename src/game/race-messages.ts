import type {
  DecisionOption,
  Incident,
  PitStopRow,
  RaceCar,
} from "../sim/race-types.ts";
import { lossAfter, repairSeconds, type DamagedPart } from "../sim/repairs.ts";
import { isDisqualified } from "../sim/race.ts";
import { gaussian, rngFor } from "../sim/rng.ts";
import { bestCompoundClass, isDry } from "../sim/tires.ts";
import { rainNow } from "../sim/weather.ts";
import type { Compound, RacePlan } from "../sim/types.ts";
import { asSeen, isUnsettled } from "./conditions.ts";
import {
  canCallIn,
  comingStop,
  currentLap,
  hasShown,
  lapsDone,
  recentStop,
  type LiveRace,
} from "./race-day.ts";
import {
  closeCall,
  quickest,
  weighAnswers,
  weighCall,
  type Outlook,
} from "./what-if.ts";

export const TIRE_NAMES: Record<Compound, string> = {
  soft: "softs",
  medium: "mediums",
  hard: "hards",
  intermediate: "intermediates",
  wet: "wets",
};

/** The stop after the given stint, in a few words. */
export function describeNextStop(
  { stints }: Pick<RacePlan, "stints">,
  stint: number,
): string {
  const next = stints[stint + 1];
  if (!next) return "No more stops planned";
  const { compound, endLap } = stints[stint];
  const tires = TIRE_NAMES[next.compound];
  // Nobody can promise when a track dries.
  return !isDry(compound) && isDry(next.compound)
    ? `Next stop around lap ${endLap}, for ${tires} once it is dry`
    : `Next stop lap ${endLap}, for ${tires}`;
}

export interface RaceMessage {
  id: string;
  lap: number;
  text: string;
  /** About the player's team, so it stands out. */
  own: boolean;
}

/** Hülkenberg, not Nico Hülkenberg, as on the radio. */
export const surname = (name: string) => name.split(" ").slice(1).join(" ");

function namesIn(race: LiveRace) {
  const cars = new Map(race.state.cars.map((c) => [c.entry.driver.id, c]));
  return {
    name: (id: string) => surname(cars.get(id)!.entry.driver.name),
    own: (id: string) => cars.get(id)!.isPlayer,
  };
}

const lower = (text: string) => text[0].toLowerCase() + text.slice(1);

function incidentText(incident: Incident, name: string): string | null {
  const { kind, cause } = incident;
  switch (kind) {
    case "crash":
      return `${name} has crashed out: ${lower(cause)}.`;
    case "breakdown":
      return `${name} is out: ${lower(cause)}.`;
    case "spin":
      return `${name} spun and lost ${incident.timeLost.toFixed(0)} seconds.`;
    case "damage":
      return `${name} has a damaged ${incident.part}. ${cause}.`;
    case "puncture":
      return `${name} has a flat tire. ${cause}.`;
    case "car-trouble":
      return `${name} has a problem: ${lower(cause)}.`;
    // These speak for themselves in the stop, the weather or the order.
    case "slow-stop":
    case "safety-car":
    case "weather-change":
    case "teammates-fighting":
    case "strategy":
      return null;
  }
}

function stopText(stop: PitStopRow, name: string): string {
  const places =
    stop.placesLost === 0
      ? ""
      : ` Lost ${stop.placesLost} ${stop.placesLost === 1 ? "place" : "places"}.`;
  const slow = stop.error ? "Slow stop: " : "";
  const repairs = stop.repairs.map(({ part, left }) =>
    left === 0
      ? ` New ${part}, back to full speed.`
      : ` The ${part} is patched up and now costs ${left.toFixed(1)} seconds a lap.`,
  );
  return `${slow}${name} took ${TIRE_NAMES[stop.to]} in ${stop.stopTime.toFixed(1)} seconds.${repairs.join("")}${places}`;
}

/** What brought out the latest safety car, as a sentence. */
function whySafetyCar({ state }: LiveRace, lap: number): string {
  const call = state.safetyCars.findLast((c) => c.lap <= lap);
  const car = state.cars.find((c) => c.entry.driver.id === call?.driverId);
  if (!call || !car) return "There is debris on the track.";
  const name = surname(car.entry.driver.name);
  switch (call.reason) {
    case "crash":
      return `${name} has crashed.`;
    case "breakdown":
      return `${name} has stopped on the track.`;
    case "debris":
      return `There is debris on the track from ${name}’s car.`;
  }
}

/** What a driver says about tires that no longer seem to suit the track. */
const FEELS = {
  slicks: "I am sliding around on these slicks. It is getting too wet.",
  dry: "These tires are overheating. It feels close to slicks out here.",
  flooded: "There is a lot of standing water. I am barely holding on.",
  calmer: "The water is going down. These wets are starting to move around.",
};

/**
 * Drivers report what they feel once per set of tires. It is a hunch, a little
 * early or late, and some drivers are better at it than others.
 */
function driverFeel(race: LiveRace): RaceMessage[] {
  const { state } = race;
  const messages: RaceMessage[] = [];
  for (const { entry, index, isPlayer } of state.cars) {
    if (!isPlayer) continue;
    const { id, name, ratings } = entry.driver;
    let told = "";
    for (const row of state.laps) {
      if (row.driverId !== id || row.tireAge === 0) continue;
      const { wetness } = state.weather[row.lap];
      if (wetness === 0 && isDry(row.compound)) continue;
      if (!hasShown(race, id, row.lap)) break;
      const rng = rngFor(state.setup.seed, 320, index, row.lap);
      const off = gaussian(rng) * (0.02 + (100 - ratings.wetWeather) * 0.0008);
      const kind = bestCompoundClass(Math.max(0, wetness + off));
      const feel =
        kind === (isDry(row.compound) ? "dry" : row.compound)
          ? null
          : isDry(row.compound)
            ? "slicks"
            : row.compound === "wet"
              ? "calmer"
              : kind === "wet"
                ? "flooded"
                : "dry";
      // The set of tires, by the lap it went on.
      const key = `${row.lap - row.tireAge} ${feel}`;
      if (!feel || told === key) continue;
      told = key;
      messages.push({
        id: `f${index}-${row.lap}`,
        lap: row.lap,
        text: `${surname(name)}: “${FEELS[feel]}”`,
        own: true,
      });
    }
  }
  return messages;
}

/** Everything heard on the radio so far, newest first. */
export function raceMessages(race: LiveRace): RaceMessage[] {
  const { state } = race;
  const { name, own } = namesIn(race);
  const done = lapsDone(race);
  const messages: RaceMessage[] = [];

  for (const incident of state.incidents) {
    if (incident.lap > done) continue;
    const [id] = incident.driverIds;
    // Incidents with a decision are told at once, as the race is waiting.
    if (incident.options.length === 0 && !hasShown(race, id, incident.lap)) {
      continue;
    }
    // Rivals only make the news when they are out of the race.
    const news = incident.kind === "crash" || incident.kind === "breakdown";
    const text = own(id) || news ? incidentText(incident, name(id)) : null;
    if (!text) continue;
    const { lap } = incident;
    messages.push({ id: `i${incident.id}`, lap, text, own: own(id) });
  }
  state.pitStops.forEach((stop, i) => {
    if (!own(stop.driverId) || !hasShown(race, stop.driverId, stop.lap)) return;
    const text = stopText(stop, name(stop.driverId));
    messages.push({ id: `p${i}`, lap: stop.lap, text, own: true });
  });
  state.replans.forEach(({ driverId, lap, plan }, i) => {
    if (!hasShown(race, driverId, lap)) return;
    const text = `New plan for ${name(driverId)}. ${describeNextStop(plan, 0)}.`;
    messages.push({ id: `n${i}`, lap, text, own: true });
  });
  for (const { lap, driverId, teammateId } of state.swaps) {
    if (!hasShown(race, driverId, lap)) continue;
    const text = `${name(driverId)} let ${name(teammateId)} through.`;
    messages.push({ id: `t${lap}-${driverId}`, lap, text, own: true });
  }
  state.movedStops.forEach(({ driverId, lap, from, to }, i) => {
    // Decided as the lap begins, so the driver has to have started it.
    if (lap > 1 && !hasShown(race, driverId, lap - 1)) return;
    const text = `${name(driverId)} will stop on lap ${to} instead of ${from}, to come out in less traffic.`;
    messages.push({ id: `m${i}`, lap, text, own: true });
  });
  if (race.over) {
    for (const car of state.cars.filter(isDisqualified)) {
      const text = `${name(car.entry.driver.id)} is disqualified for racing on only one kind of tires.`;
      const lap = state.setup.track.laps;
      messages.push({ id: `q${car.index}`, lap, text, own: true });
    }
  }
  const seen = asSeen(race).lap;
  // The flags and the sky are plain to see, so these need no waiting.
  state.conditions.forEach((now, i) => {
    const before = state.conditions[i - 1];
    const say = (id: string, text: string) =>
      messages.push({ id: `${id}${now.lap}`, lap: now.lap, text, own: false });
    if (now.safetyCar && !before?.safetyCar) {
      const why = whySafetyCar(race, now.lap - 1);
      say("s", `Safety car. ${why} Everyone closes up, and stops cost less.`);
    }
    if (!now.safetyCar && before?.safetyCar) say("g", "Racing again.");
    // Rain can start or stop partway around a lap, and is news only then.
    if (now.lap > seen) return;
    const rains = rainNow(now) > 0;
    const rained = before ? rainNow(before) > 0 : state.weather[0].rain > 0;
    if (rains && (!rained || i === 0)) {
      say("r", rained ? "It is raining." : "The first drops of rain.");
    }
    if (!rains && rained) say("d", "The rain has stopped for now.");
  });
  messages.push(...driverFeel(race));
  return messages
    .map((message, order) => ({ message, order }))
    .sort((a, b) => b.message.lap - a.message.lap || b.order - a.order)
    .map(({ message }) => message);
}

export interface Choice<Option extends string = DecisionOption> {
  option: Option;
  label: string;
  effect: string;
  advised: boolean;
  /** For choices about a stop: what it does to the strategy. */
  strategy?: StrategyNote;
}

export interface StrategyNote {
  /** The tires that are on the car once this is settled. */
  tires: Compound;
  /** What happens to them, such as "New hards on lap 24". */
  now: string;
  /** How long they stay on, and what comes after them. */
  then: string;
  /** The time gained or lost by it, in words. */
  time: string;
  news: "good" | "bad" | null;
}

export interface DecisionCard<Option extends string = DecisionOption> {
  id: number;
  title: string;
  text: string;
  adviser: "Strategist" | "Race engineer";
  choices: Choice<Option>[];
}

/** What to do about a call the strategist has doubts about. */
export type CallAnswer = "cancel" | "change" | "pit";

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
const seconds = (count: number) => {
  const n = Math.max(1, Math.round(Math.abs(count)));
  return `${n} ${n === 1 ? "second" : "seconds"}`;
};

/** Seconds by which a plan is expected to win even if the track surprises. */
const CLEAR_IN_RAIN = 20;

function strategyNote(
  race: LiveRace,
  driverId: string,
  { plan, fits, gain }: Outlook,
): StrategyNote {
  const [first, ...rest] = fits ? plan.slice(1) : plan;
  const name = capital(TIRE_NAMES[first.compound]);
  const stop = plan[0].endLap;
  const when =
    stop === currentLap(race, driverId) ? "this lap" : `on lap ${stop}`;
  const unsure = isUnsettled(race);
  const close = Math.abs(gain) < closeCall(race);
  // Seconds would say more than anyone knows while the track is changing.
  const size = !unsure
    ? `About ${seconds(gain)}`
    : Math.abs(gain) < CLEAR_IN_RAIN
      ? "Could be"
      : "Looks";
  return {
    tires: first.compound,
    now: fits ? `New ${TIRE_NAMES[first.compound]} ${when}` : `${name} stay on`,
    then:
      rest.length === 0
        ? "To the finish"
        : `Until lap ${first.endLap}, then ${TIRE_NAMES[rest[0].compound]}`,
    time: close
      ? unsure
        ? "Too close to call"
        : "About the same time"
      : `${size} ${gain > 0 ? "faster" : "slower"}`,
    news: close ? null : gain > 0 ? "good" : "bad",
  };
}

/** A stop right after the last one may be a mistake, so the prompt says so. */
function justStopped(race: LiveRace, driverId: string, driver: string) {
  const recent = comingStop(race, driverId) ? null : recentStop(race, driverId);
  if (!recent) return "";
  const { stop, status, planned } = recent;
  const verb = status === "done" ? "has just stopped" : "is in the pits";
  const plan = planned ? " according to the planned strategy" : "";
  return `${driver} ${verb} for ${TIRE_NAMES[stop.to]}${plan}. `;
}

/** Seconds a call must cost before the strategist calls it a big mistake. */
const BIG_MISTAKE = 12;

/**
 * The strategist's view of a call to the pits, or of other tires for a stop that
 * is on its way. Null if there is nothing to decide.
 */
export function describeCall(
  race: LiveRace,
  driverId: string,
  tires: Compound,
): DecisionCard<CallAnswer> | null {
  const coming = comingStop(race, driverId);
  if (coming ? coming.tires === tires : !canCallIn(race, driverId)) return null;
  const driver = namesIn(race).name(driverId);
  const { stay, wanted, better } = weighCall(race, driverId, tires);
  const best = quickest([stay, wanted, ...(better ? [better.outlook] : [])]);
  const [mine, other] = [tires, better?.tires ?? tires].map(
    (compound) => TIRE_NAMES[compound],
  );

  const view = () => {
    if (best === wanted) {
      return best.gain < closeCall(race) && !stay.illegal
        ? "Your strategist sees little between these."
        : "Your strategist agrees with you.";
    }
    const instead =
      best !== stay
        ? `take ${other}`
        : coming
          ? `keep to ${TIRE_NAMES[coming.tires]}`
          : "stay out";
    if (-wanted.gain >= BIG_MISTAKE) {
      return `Your strategist thinks this is a big mistake, and would ${instead}.`;
    }
    return -wanted.gain < closeCall(race)
      ? "Your strategist sees little between these."
      : `Your strategist would ${instead}.`;
  };
  const choice = (
    option: CallAnswer,
    label: string,
    outlook: Outlook,
    effect = "",
  ): Choice<CallAnswer> => ({
    option,
    label,
    effect: outlook.illegal
      ? "Still needs a stop for a second kind of tires"
      : effect,
    advised: outlook === best,
    strategy: strategyNote(race, driverId, outlook),
  });
  return {
    // Not an incident, which count up from 0.
    id: -1,
    title: coming
      ? `Change ${driver}’s stop to ${mine}?`
      : `Box ${driver} for ${mine}?`,
    text: justStopped(race, driverId, driver) + view(),
    adviser: "Strategist",
    choices: [
      choice("pit", coming ? `Change to ${mine}` : `Box for ${mine}`, wanted),
      ...(better
        ? [
            choice(
              "change",
              coming ? `Change to ${other}` : `Box for ${other}`,
              better.outlook,
            ),
          ]
        : []),
      choice(
        "cancel",
        coming ? `Keep ${TIRE_NAMES[coming.tires]}` : "Stay out",
        stay,
      ),
    ],
  };
}

/** Why the strategist would or would not stop under the safety car. */
function safetyCarReason({ plan, stint, tireWear }: RaceCar): string {
  const next = plan.stints[stint];
  if (stint < plan.stints.length - 1) {
    return `The plan has a stop on lap ${next.endLap}, and it costs much less now.`;
  }
  return tireWear > 0.6
    ? "No stop is planned, but fresh tires would be cheap now."
    : "No stop is planned, and these tires have life left.";
}

/** What a stop does about a damaged part, and how long that takes. */
function repairEffect(part: DamagedPart, car: RaceCar): string {
  const takes = `about ${repairSeconds(part)} seconds on top of a stop`;
  const wound = car.wounds.findLast((w) => w.part === part && !w.patched);
  const left = wound ? lossAfter(wound) : 0;
  return left === 0
    ? `A new ${part}, ${takes}`
    : `A patch cuts the loss to ${left.toFixed(1)} seconds a lap, ${takes}`;
}

/** What agreeing with the strategist comes down to, in a few words. */
function proposalLabel({ lap, proposal }: Incident): string {
  const { reason, plan } = proposal!;
  const [{ endLap }, next] = plan.stints;
  if (reason === "still-wet") return "wait for a drier track";
  if (reason === "wrong-tires") return `take ${TIRE_NAMES[next.compound]}`;
  return endLap > lap + 1 ? "stay out longer" : "come in now";
}

/** Why the strategist wants to leave the plan. */
function describeProposal(
  { lap, proposal }: Incident,
  { plan, stint, compound }: RaceCar,
  driver: string,
  toGo: string,
): [title: string, text: string] {
  const { reason, plan: wanted } = proposal!;
  const stop = plan.stints[stint].endLap;
  const planned = plan.stints[stint + 1];
  const to = wanted.stints[0].endLap;
  const on = TIRE_NAMES[compound];
  switch (reason) {
    case "traffic":
      return to > stop
        ? [
            `Keep ${driver} out longer?`,
            `The planned stop on lap ${stop} would put ${driver} in traffic. Your strategist wants to wait until lap ${to}.`,
          ]
        : [
            `Bring ${driver} in early?`,
            `Stopping on lap ${to} instead of lap ${stop} should bring ${driver} out in less traffic.`,
          ];
    case "worn-tires":
      return [
        `${driver}’s ${on} are worn out`,
        `The plan keeps them on ${planned ? `until lap ${stop}` : "to the finish"}, ${toGo}. Worn tires are slow, and go flat more easily.`,
      ];
    case "second-tires":
      return [
        `${driver} still needs a second kind of tires`,
        `A dry race needs two, and lap ${lap + 1} is the last chance to stop.`,
      ];
    case "still-wet":
      return [
        `Too wet for ${driver}’s stop?`,
        `The plan is ${TIRE_NAMES[planned.compound]} on lap ${stop}, but the track still looks too wet for them.`,
      ];
    case "wrong-tires":
      return [
        `Other tires for ${driver}’s stop?`,
        `The plan is ${TIRE_NAMES[planned.compound]} on lap ${stop}, but they may not suit the track now.`,
      ];
  }
}

const weatherTires = ({ tires }: Incident) =>
  !tires || tires === "slicks" || tires === "auto"
    ? "slicks"
    : TIRE_NAMES[tires];

/** Puts an incident to the player in plain words. */
export function describeDecision(
  race: LiveRace,
  incident: Incident,
): DecisionCard {
  const { state } = race;
  const { name } = namesIn(race);
  const [id, other] = incident.driverIds;
  const driver = name(id);
  const car = state.cars.find((c) => c.entry.driver.id === id)!;
  const lapsLeft = state.setup.track.laps - state.lap;
  const toGo = `${lapsLeft} ${lapsLeft === 1 ? "lap" : "laps"} to go`;
  const repairs = incident.kind === "damage";
  const say = (option: DecisionOption): [string, string] => {
    switch (option) {
      case "pit":
        if (repairs) {
          return ["Repair it in the pits", repairEffect(incident.part!, car)];
        }
        if (incident.kind === "safety-car") {
          return [`Box ${driver}`, "A stop costs about half the usual time"];
        }
        if (incident.kind === "weather-change") {
          return ["Change tires", "Costs a stop, and could be too early"];
        }
        return ["Pit now", "Then back to full speed"];
      case "carry-on":
        if (repairs) {
          return [
            "Carry on damaged",
            `Slower by ${car.damage.toFixed(1)} seconds a lap`,
          ];
        }
        if (incident.kind === "puncture") {
          return [
            "Nurse it round",
            "7 seconds a lap slower, and the tire may fail",
          ];
        }
        return [
          "Keep going flat out",
          "Full speed, but the car may break down",
        ];
      case "slow-down":
        return ["Slow down", "1.2 seconds a lap slower, but much safer"];
      case "retire":
        return ["Retire the car", `${driver}’s race is over`];
      case "push":
        return ["Push to recover", "Faster, but harder on tires and riskier"];
      case "hold":
        if (incident.kind === "slow-stop") {
          return ["Settle down", "Keep to the normal pace"];
        }
        return incident.kind === "safety-car"
          ? ["Stay out", "Keep the place on the track"]
          : ["Wait", "Saves a stop for now, but could cost time every lap"];
      case "new-plan":
        return [`Agree: ${proposalLabel(incident)}`, ""];
      case "keep-plan":
        return [
          "Disagree: keep the plan",
          incident.proposal!.reason === "second-tires"
            ? `${driver} is disqualified and scores nothing`
            : "",
        ];
      case "let-race":
        return ["Let them race", "The quicker one finds a way past"];
      case "team-order":
        return [
          `Let ${name(other)} past`,
          `${driver} gives up the place on the next lap`,
        ];
    }
  };

  const words = (): [string, string] => {
    switch (incident.kind) {
      case "damage":
        return [
          `${driver} has a damaged ${incident.part}`,
          `${incident.cause}, ${toGo}.`,
        ];
      case "puncture":
        return [`${driver} has a flat tire`, `${incident.cause}, ${toGo}.`];
      case "car-trouble":
        return [`${driver}’s car is in trouble`, `${incident.cause}, ${toGo}.`];
      case "safety-car":
        return [
          `Safety car: bring ${driver} in?`,
          `${whySafetyCar(race, state.lap)} ${driver} is on ${TIRE_NAMES[car.compound]} that are ${car.tireAge} ${car.tireAge === 1 ? "lap" : "laps"} old, ${toGo}. ${safetyCarReason(car)}`,
        ];
      case "weather-change":
        return [
          incident.cause === "Rain"
            ? `Rain: change ${driver}’s tires?`
            : `The track is drying: change ${driver}’s tires?`,
          `${driver} is on ${TIRE_NAMES[car.compound]}, ${Math.round(car.tireWear * 100)}% worn, ${toGo}. Your strategist thinks the track is about to suit ${weatherTires(incident)}, but that is a judgment. Compare the lap times on each kind of tires.`,
        ];
      case "slow-stop":
        return [
          `Slow stop for ${driver}`,
          `The crew lost ${incident.timeLost.toFixed(0)} seconds, ${toGo}.`,
        ];
      case "strategy":
        return describeProposal(incident, car, driver, toGo);
      default:
        return [
          `${name(other)} is right behind ${driver}`,
          `Your drivers are fighting each other, ${toGo}.`,
        ];
    }
  };

  const [title, text] = words();
  const engineer = ["damage", "puncture", "car-trouble"];
  const outlooks = weighAnswers(race, incident);
  const best = outlooks.size > 0 ? quickest([...outlooks.values()]) : null;
  return {
    id: incident.id,
    title,
    text,
    adviser: engineer.includes(incident.kind) ? "Race engineer" : "Strategist",
    choices: incident.options.map((option) => {
      const [label, effect] = say(option);
      const outlook = outlooks.get(option);
      return {
        option,
        label,
        effect,
        // The advice goes by the times on show, where there are any.
        advised: best ? outlook === best : option === incident.advice,
        strategy: outlook && strategyNote(race, id, outlook),
      };
    }),
  };
}
