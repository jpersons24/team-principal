import type {
  DecisionOption,
  Incident,
  PitStopRow,
} from "../sim/race-types.ts";
import { isDry } from "../sim/tires.ts";
import type { Compound, RacePlan } from "../sim/types.ts";
import { hasShown, lapsDone, recentStop, type LiveRace } from "./race-day.ts";

export const TIRE_NAMES: Record<Compound, string> = {
  soft: "softs",
  medium: "mediums",
  hard: "hards",
  intermediate: "intermediates",
  wet: "wets",
};

/** The stop after the given stint, in a few words. */
export function describeNextStop({ stints }: RacePlan, stint: number): string {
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
      return `${name} has a damaged car. ${cause}.`;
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
  return `${slow}${name} took ${TIRE_NAMES[stop.to]} in ${stop.stopTime.toFixed(1)} seconds.${places}`;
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
  // The flags and the sky are plain to see, so these need no waiting.
  state.conditions.forEach((now, i) => {
    const before = state.conditions[i - 1];
    const say = (id: string, text: string) =>
      messages.push({ id: `${id}${now.lap}`, lap: now.lap, text, own: false });
    if (now.safetyCar && !before?.safetyCar) {
      say("s", "Safety car. Everyone closes up, and stops cost less.");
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

/** Checks that the player really wants another stop right after the last one. */
export function describeSecondStop(
  race: LiveRace,
  driverId: string,
  tires: Compound,
): DecisionCard<"pit" | "cancel"> | null {
  const recent = recentStop(race, driverId);
  if (!recent || recent.canChange) return null;
  const driver = namesIn(race).name(driverId);
  const { stop, status, planned } = recent;
  const verb = {
    coming: "is about to stop",
    "under way": "is in the pits",
    done: "has just stopped",
  }[status];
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
          return ["Repair it in the pits", "About 7 seconds on top of a stop"];
        }
        if (incident.kind === "safety-car") {
          return ["Pit now", "Costs about half as much time as usual"];
        }
        if (incident.kind === "weather-change") {
          return ["Change tires now", "Costs a stop, but suits the track"];
        }
        return ["Pit now", "Costs a stop, then back to full speed"];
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
        return [`Let ${name(other)} past`, `${driver} gives up the place`];
    }
  };

  const words = (): [string, string] => {
    switch (incident.kind) {
      case "damage":
        return [`${driver} has a damaged car`, `${incident.cause}, ${toGo}.`];
      case "puncture":
        return [`${driver} has a flat tire`, `${incident.cause}, ${toGo}.`];
      case "car-trouble":
        return [`${driver}’s car is in trouble`, `${incident.cause}, ${toGo}.`];
      case "safety-car":
        return [
          `Safety car: bring ${driver} in?`,
          `On ${TIRE_NAMES[car.compound]} that are ${car.tireAge} laps old, ${toGo}.`,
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
