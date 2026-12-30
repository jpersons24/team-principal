import type {
  DecisionOption,
  Incident,
  PitStopRow,
  RaceCar,
} from "../sim/race-types.ts";
import { lossAfter, repairSeconds, type DamagedPart } from "../sim/repairs.ts";
import { isDry } from "../sim/tires.ts";
import type { Compound, RacePlan } from "../sim/types.ts";
import { pitWarning } from "./pit-advice.ts";
import {
  answerLap,
  comingStop,
  currentLap,
  hasShown,
  lapsDone,
  recentStop,
  type LiveRace,
} from "./race-day.ts";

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
    if (now.rain > 0 && !before?.rain) say("r", "It is raining.");
    if (now.rain === 0 && before?.rain)
      say("d", "The rain has stopped. The track starts to dry.");
  });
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

/** Checks that the player really wants another stop right after the last one. */
function describeSecondStop(
  race: LiveRace,
  driverId: string,
  tires: Compound,
): DecisionCard<CallAnswer> | null {
  if (comingStop(race, driverId)) return null;
  const recent = recentStop(race, driverId);
  if (!recent) return null;
  const driver = namesIn(race).name(driverId);
  const { stop, status, planned } = recent;
  const verb = status === "done" ? "has just stopped" : "is in the pits";
  const plan = planned ? " according to the planned strategy" : "";
  const set = stop.to === tires ? "another set" : "a set";
  return {
    // Not an incident, which count up from 0.
    id: -1,
    title: `Pit ${driver} again?`,
    text: `${driver} ${verb} for ${stop.to} tires${plan}. Are you sure you want to call ${driver} in to pit again for ${set} of ${tires} tires?`,
    adviser: "Strategist",
    choices: [
      {
        option: "cancel",
        label: "No, stay out",
        effect: `Carry on with the ${TIRE_NAMES[stop.to]}`,
        advised: false,
      },
      {
        option: "pit",
        label: "Yes, pit again",
        effect: `Costs about ${Math.round(race.state.setup.track.pitLoss + 3)} seconds more`,
        advised: false,
      },
    ],
  };
}

/** What the strategist says to a call, or null if there is nothing against it. */
export function describeCall(
  race: LiveRace,
  driverId: string,
  tires: Compound,
): DecisionCard<CallAnswer> | null {
  const again = describeSecondStop(race, driverId, tires);
  if (again) return again;
  const warning = pitWarning(race, driverId, tires);
  if (!warning) return null;
  const driver = namesIn(race).name(driverId);
  const cost = `about ${Math.round(warning.cost)} seconds`;
  const [wanted, better] = [TIRE_NAMES[tires], TIRE_NAMES[warning.better]];
  if (warning.about === "stop") {
    return {
      id: -1,
      title: `Box ${driver} now?`,
      text: `Your strategist thinks this is a big mistake. Stopping now should cost ${cost} over the rest of the race, compared with the current plan.`,
      adviser: "Strategist",
      choices: [
        {
          option: "cancel",
          label: "Stay out",
          effect: "Keep to the current plan",
          advised: true,
        },
        {
          option: "pit",
          label: "Box anyway",
          effect: `Take ${wanted} as you said`,
          advised: false,
        },
      ],
    };
  }
  return {
    id: -1,
    title: `${wanted[0].toUpperCase()}${wanted.slice(1)} for ${driver}?`,
    text: `Your strategist thinks these are the wrong tires. They should cost ${cost} more than ${better} over the rest of the race.`,
    adviser: "Strategist",
    choices: [
      {
        option: "change",
        label: `Take ${better}`,
        effect: "Stop, but for these tires",
        advised: true,
      },
      {
        option: "pit",
        label: `Take ${wanted} anyway`,
        effect: "Do it your way",
        advised: false,
      },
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
  const wait = answerLap(race, incident) - currentLap(race, id);
  const when =
    wait <= 0
      ? "Stops at the end of this lap"
      : `Stops in ${wait === 1 ? "one more lap" : `${wait} more laps`}`;

  const say = (option: DecisionOption): [string, string] => {
    switch (option) {
      case "pit":
        if (repairs) {
          return [
            "Repair it in the pits",
            `${when}. ${repairEffect(incident.part!, car)}`,
          ];
        }
        if (incident.kind === "safety-car") {
          return [`Box ${driver}`, `${when}. Costs about half the usual time`];
        }
        if (incident.kind === "weather-change") {
          return ["Change tires", `${when}. Costs a stop, but suits the track`];
        }
        return ["Pit now", `${when}. Then back to full speed`];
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
          : ["Wait", "Stay on these tires for now"];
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
          `On ${TIRE_NAMES[car.compound]}, ${toGo}.`,
        ];
      case "slow-stop":
        return [
          `Slow stop for ${driver}`,
          `The crew lost ${incident.timeLost.toFixed(0)} seconds, ${toGo}.`,
        ];
      default:
        return [
          `${name(other)} is right behind ${driver}`,
          `Your drivers are fighting each other, ${toGo}.`,
        ];
    }
  };

  const [title, text] = words();
  const engineer = ["damage", "puncture", "car-trouble"];
  return {
    id: incident.id,
    title,
    text,
    adviser: engineer.includes(incident.kind) ? "Race engineer" : "Strategist",
    choices: incident.options.map((option) => {
      const [label, effect] = say(option);
      return { option, label, effect, advised: option === incident.advice };
    }),
  };
}
