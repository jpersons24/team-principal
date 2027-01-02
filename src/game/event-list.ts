import { MILLION, STARTING_MORALE } from "../data/economy.ts";
import { HAPPY, UNHAPPY } from "../data/morale.ts";
import { ROLE_LIST, STAFF_ROLES } from "../data/staff.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import type {
  CompletedRace,
  InboxMessage,
  ResultRow,
  SaveGame,
  StaffRole,
} from "../sim/types.ts";
import { partInfo } from "./car-parts.ts";
import type { Rng } from "../sim/rng.ts";
import { skillOf } from "./staff.ts";

// Everything that can happen between two races. Each event looks at the team
// and either has something to say or returns null. The last choice is what
// happens when the player does not answer, so it must never cost money.

/** What an event gets to see: the team right after a race. */
export interface EventView {
  save: SaveGame;
  race: CompletedRace;
  own: ResultRow[];
  rng: Rng;
}

type Written = Pick<InboxMessage, "from" | "title" | "text" | "choices">;

export interface GameEvent {
  id: string;
  /** How likely it is next to others that fit as well. */
  weight: number;
  write: (view: EventView) => Written | null;
}

const team = (save: SaveGame) =>
  save.teams.find((t) => t.id === save.playerTeamId)!;
const nameOf = (save: SaveGame, id: string) =>
  save.drivers.find((d) => d.id === id)!.name;
const moodOf = (save: SaveGame, id: string) =>
  save.morale.drivers[id] ?? STARTING_MORALE;
const both = (save: SaveGame, by: number) =>
  Object.fromEntries(team(save).driverIds.map((id) => [id, by]));
const pick = <T>(list: readonly T[], rng: Rng): T =>
  list[Math.floor(rng() * list.length)];

/** Who works with the driver in question, for a word in the right place. */
const engineerOf = (save: SaveGame, driverId: string) =>
  save.people[
    team(save).driverIds[0] === driverId ? "engineer-1" : "engineer-2"
  ].name;

export const EVENTS: GameEvent[] = [
  {
    id: "unhappy-driver",
    weight: 4,
    write: ({ save }) => {
      const [id] = team(save)
        .driverIds.filter((d) => moodOf(save, d) < UNHAPPY + 8)
        .toSorted((a, b) => moodOf(save, a) - moodOf(save, b));
      if (!id) return null;
      const mate = team(save).driverIds.find((d) => d !== id)!;
      const name = nameOf(save, id);
      return {
        from: engineerOf(save, id),
        title: `${name} wants a word`,
        text: `${name} sat through the debrief with crossed arms and left without a word. They feel that nobody is listening.`,
        choices: [
          {
            label: "Pay a bonus and say sorry",
            effects: {
              money: -0.5 * MILLION,
              drivers: { [id]: 14, [mate]: -2 },
            },
            result: `${name} smiled for the first time in weeks. Their teammate heard about the bonus.`,
          },
          {
            label: "Listen over a long dinner",
            effects: { drivers: { [id]: 7 } },
            result: `It took three courses, but ${name} feels heard.`,
            risk: {
              chance: 0.25,
              effects: { drivers: { [id]: -3 } },
              result: `The conversation turned into an argument before dessert.`,
            },
          },
          {
            label: "Tell them to drive faster",
            effects: { drivers: { [id]: -5 }, mood: { raceTeam: 1 } },
            result: `${name} nodded, slowly. The engineers quietly agree with you.`,
          },
        ],
      };
    },
  },
  {
    id: "crew-member-quits",
    weight: 4,
    write: ({ save }) => {
      if (save.morale.pitCrew >= UNHAPPY) return null;
      const person = save.people["pit-crew"];
      if (person.trait === "loyal") return null;
      return {
        from: person.name,
        title: "A wheel gunner hands in their notice",
        text: "The quickest pair of hands in the pit crew has had enough, and has an offer from a bakery. Better hours, they say.",
        choices: [
          {
            label: "Offer a raise to everyone",
            effects: {
              mood: { pitCrew: 10 },
              staff: { role: "pit-crew", wage: 1.15 },
            },
            result: "They stayed. The bakery sent a cake.",
          },
          {
            label: "Pay for a weekend away",
            effects: { money: -0.25 * MILLION, mood: { pitCrew: 8 } },
            result: "The crew came back tired, sunburned and friends again.",
            risk: {
              chance: 0.3,
              effects: {
                money: -0.25 * MILLION,
                mood: { pitCrew: 4 },
                staff: { role: "pit-crew", skill: -3 },
              },
              result: "A lovely weekend. They still left for the bakery.",
            },
          },
          {
            label: "Let them go",
            effects: {
              mood: { pitCrew: -2 },
              staff: { role: "pit-crew", skill: -4 },
            },
            result: "The stops will be slower for a while. The bread is good.",
          },
        ],
      };
    },
  },
  {
    id: "rival-offer",
    weight: 3,
    write: ({ save, rng }) => {
      const wanted = ROLE_LIST.filter(
        (role) =>
          role !== "pit-crew" &&
          save.people[role].trait !== "loyal" &&
          (skillOf(save, role) >= 68 || save.morale.raceTeam < UNHAPPY) &&
          skillOf(save, role) >= 58,
      );
      if (wanted.length === 0) return null;
      const role: StaffRole = pick(wanted, rng);
      const { name } = save.people[role];
      const job = STAFF_ROLES[role].name.toLowerCase().replace(/ \d$/, "");
      const rival = pick(
        save.teams.filter((t) => t.id !== save.playerTeamId),
        rng,
      );
      return {
        from: name,
        title: `${rival.name} calls your ${job}`,
        text: `${name} has an offer from ${rival.name}, and told you first. They would rather stay, if it is worth it.`,
        choices: [
          {
            label: "Match the offer",
            effects: { staff: { role, wage: 1.3 }, mood: { raceTeam: 2 } },
            result: `${name} tore up the other contract in front of you. A nice touch.`,
          },
          {
            label: "Promise a big future here",
            effects: { mood: { raceTeam: 1 } },
            result: `${name} believes in the project, and stays.`,
            risk: {
              chance: save.morale.raceTeam >= HAPPY ? 0.15 : 0.45,
              effects: { staff: { role, leaves: true } },
              result: `${name} believes in ${rival.name} a little more.`,
            },
          },
          {
            label: "Wish them luck",
            effects: {
              staff: { role, leaves: true },
              mood: { raceTeam: -2 },
            },
            result: `${name} left a card on every desk. Someone from the garage is standing in until you hire a new ${job}.`,
          },
        ],
      };
    },
  },
  {
    id: "failed-part",
    weight: 5,
    write: ({ save, race }) => {
      const failed = race.partResults?.find((r) => r.gain === 0);
      if (!failed) return null;
      const part = partInfo(failed.part).name.toLowerCase();
      return {
        from: save.technicalDirector.name,
        title: `What went wrong with the ${part}?`,
        text: `The new ${part} looked great on the screen and did nothing on the track. The workshop is waiting to hear what you think about it.`,
        choices: [
          {
            label: "Pay for a proper look",
            effects: {
              money: -0.3 * MILLION,
              research: 15,
              mood: { development: 1 },
            },
            result: "Two days of tests found the mistake, and a few new ideas.",
          },
          {
            label: "Back the workshop",
            effects: { mood: { development: 5 } },
            result: "You said that whoever never fails never tries. It worked.",
          },
          {
            label: "Ask who is to blame",
            effects: { research: 6, mood: { development: -5 } },
            result:
              "You got a long report, a short apology and a cold silence.",
          },
        ],
      };
    },
  },
  {
    id: "botched-stop",
    weight: 4,
    write: ({ save, race }) => {
      const change = race.moraleChanges?.find((c) => c.group === "pitCrew");
      if (!change?.reasons.some((r) => r.reason.startsWith("Botched"))) {
        return null;
      }
      return {
        from: "The press office",
        title: "Everyone is asking about that pit stop",
        text: "A slow-motion video of it has been watched four million times. The press wants to know whose fault it was.",
        choices: [
          {
            label: "Take the blame yourself",
            effects: { reputation: -1, mood: { pitCrew: 6 } },
            result: "The crew will not forget that you stood up for them.",
          },
          {
            label: "Blame the crew",
            effects: { mood: { pitCrew: -7 }, drivers: both(save, 2) },
            result: "The drivers liked it. The crew has stopped saying hello.",
          },
          {
            label: "Say nothing",
            effects: { mood: { pitCrew: -1 } },
            result: "By Wednesday, the press had found a dog on a skateboard.",
          },
        ],
      };
    },
  },
  {
    id: "sponsor-complaint",
    weight: 4,
    write: ({ save }) => {
      const recent = save.races.slice(-3);
      const sponsor = save.sponsors.find(
        (s) =>
          recent.length === 3 &&
          recent.every(
            (r) =>
              r.money.some((m) => m.label === s.sponsor) &&
              !r.money.some((m) => m.label === `${s.sponsor} bonus`),
          ),
      )?.sponsor;
      if (!sponsor) return null;
      return {
        from: sponsor,
        title: `${sponsor} is not amused`,
        text: "Three races without a result to show their customers. They ask, politely, what exactly they are paying for.",
        choices: [
          {
            label: "Give them a day at the factory",
            effects: {
              money: -0.2 * MILLION,
              reputation: 2,
              mood: { office: 2 },
            },
            result: "They got to hold a wheel gun. All is forgiven.",
          },
          {
            label: "Send the drivers to film an advert",
            effects: { reputation: 1, drivers: both(save, -4) },
            result:
              "The advert is charming. The drivers never want to see a shampoo bottle again.",
          },
          {
            label: "Promise to do better",
            effects: { reputation: -2, mood: { office: -2 } },
            result: "They wrote it down, with the date.",
          },
        ],
      };
    },
  },
  {
    id: "celebration",
    weight: 4,
    write: ({ save, race, own }) => {
      const best = own
        .filter((r) => !r.retired && race.research.expected - r.position >= 6)
        .toSorted((a, b) => a.position - b.position)[0];
      if (!best) return null;
      const name = nameOf(save, best.driverId);
      return {
        from: "Everyone at the factory",
        title: "Is there going to be a party?",
        text: `After what ${name} did on Sunday, someone has already hung up the balloons.`,
        choices: [
          {
            label: "Throw a proper party",
            effects: {
              money: -0.2 * MILLION,
              mood: { raceTeam: 3, pitCrew: 3, development: 3, office: 3 },
            },
            result: "The technical director can dance. Nobody knew.",
          },
          {
            label: "Cake in the canteen",
            effects: { mood: { raceTeam: 1, pitCrew: 1, office: 1 } },
            result: "A good cake, and everyone was home by six.",
          },
          {
            label: "Back to work",
            effects: { research: 8, mood: { development: -2, pitCrew: -1 } },
            result: "The balloons came down. The work got done.",
          },
        ],
      };
    },
  },
  {
    id: "teammates-fall-out",
    weight: 3,
    write: ({ save, own }) => {
      const [first, second] = own.toSorted((a, b) => a.position - b.position);
      if (!second || first.retired || second.retired) return null;
      if (second.position - first.position > 3) return null;
      const [a, b] = [first.driverId, second.driverId];
      return {
        from: engineerOf(save, b),
        title: "Your drivers are not speaking",
        text: `${nameOf(save, b)} thinks that ${nameOf(save, a)} got too close on track. ${nameOf(save, a)} thinks that this is called racing.`,
        choices: [
          {
            label: `Side with ${nameOf(save, a)}`,
            effects: { drivers: { [a]: 5, [b]: -6 } },
            result: `${nameOf(save, a)} has asked for a copy of the minutes.`,
          },
          {
            label: `Side with ${nameOf(save, b)}`,
            effects: { drivers: { [a]: -6, [b]: 5 } },
            result: `${nameOf(save, b)} thanked you. Twice, and loudly.`,
          },
          {
            label: "Lock them in a room",
            effects: { drivers: { [a]: 2, [b]: 2 } },
            result: "They came out an hour later, united against you.",
            risk: {
              chance: 0.4,
              effects: { drivers: { [a]: -3, [b]: -3 } },
              result: "They came out after an hour, by different doors.",
            },
          },
        ],
      };
    },
  },
  {
    id: "charity-day",
    weight: 2,
    write: () => ({
      from: "The town council",
      title: "An open day for the town",
      text: "The children’s hospital next door asks whether the team would open its doors for a day, with the cars and the pit crew.",
      choices: [
        {
          label: "Yes, with everything we have",
          effects: {
            money: -0.15 * MILLION,
            reputation: 2,
            mood: { office: 2, pitCrew: 1 },
          },
          result: "A girl of seven changed a wheel in nine seconds.",
        },
        {
          label: "Send a show car",
          effects: { reputation: 1 },
          result: "It came back covered in stickers. They are staying on.",
        },
        {
          label: "We have no time",
          effects: { reputation: -1 },
          result: "They understood. The local paper did too, on page one.",
        },
      ],
    }),
  },
  {
    id: "leaked-photo",
    weight: 2,
    write: ({ save }) =>
      save.partBuilds.length === 0
        ? null
        : {
            from: "The press office",
            title: "Your new part is on the internet",
            text: "Someone posted a photo of what the workshop is working on. Every rival has zoomed in by now.",
            choices: [
              {
                label: "Find out who did it",
                effects: { research: 5, mood: { office: -4, development: -2 } },
                result: "It was the intern. It is always the intern.",
              },
              {
                label: "Post five fake ones",
                effects: { reputation: 1, mood: { development: 2 } },
                result: "Two rivals are now testing a wing shaped like a duck.",
              },
              {
                label: "Ignore it",
                effects: { mood: { development: -2 } },
                result: "The workshop has put a curtain up.",
              },
            ],
          },
  },
  {
    id: "used-machine",
    weight: 2,
    write: () => ({
      from: "A man called Trevor",
      title: "A bargain, if you are quick",
      text: "Trevor has a milling machine in his van. It used to belong to a team that won things, and he needs it gone by Friday.",
      choices: [
        {
          label: "Buy it",
          effects: { money: -0.6 * MILLION, research: 30 },
          result: "It hums like a choir. The workshop has given it a name.",
          risk: {
            chance: 0.35,
            effects: { money: -0.6 * MILLION, mood: { development: -2 } },
            result: "It is a washing machine. A good one, to be fair.",
          },
        },
        {
          label: "No thank you",
          effects: {},
          result: "Trevor shook his head, and your hand.",
        },
      ],
    }),
  },
  {
    id: "flu",
    weight: 2,
    write: ({ save }) =>
      save.partBuilds.length === 0
        ? null
        : {
            from: save.technicalDirector.name,
            title: "Half the workshop is in bed",
            text: "The flu has reached the development building. Those who are left ask how you want to do this.",
            choices: [
              {
                label: "Hire help from outside",
                effects: { money: -0.35 * MILLION },
                result: "The work went on, and everyone got better.",
              },
              {
                label: "Ask the rest to work on",
                effects: { mood: { development: -6 } },
                result: "The work got done, between the sneezes.",
              },
              {
                label: "Let everyone rest",
                effects: { delay: 1, mood: { development: 2 } },
                result: "The parts are a race late. Nobody minds but you.",
              },
            ],
          },
  },
  {
    id: "documentary",
    weight: 2,
    write: ({ save }) => ({
      from: "A streaming service",
      title: "They want to film everything",
      text: "A camera crew would like to follow the team for a race: the garage, the meetings, the arguments.",
      choices: [
        {
          label: "Let them in",
          effects: {
            money: 0.6 * MILLION,
            reputation: 1,
            mood: { raceTeam: -4, pitCrew: -2 },
          },
          result: "You are in every shot. So is a sandwich you left behind.",
        },
        {
          label: "Only the drivers",
          effects: { money: 0.25 * MILLION, drivers: both(save, -2) },
          result: "An hour of two people looking out of windows. It is a hit.",
        },
        {
          label: "No cameras",
          effects: { mood: { raceTeam: 1 } },
          result: "The engineers can go back to swearing in peace.",
        },
      ],
    }),
  },
  {
    id: "office-heating",
    weight: 2,
    write: ({ save, rng }) => ({
      from: "The office",
      title: pick(
        ["The heating has given up", "The coffee machine is dead"],
        rng,
      ),
      text: "Morale has survived a lot this season, but it may not survive this. People are working in their coats and looking at other jobs.",
      choices: [
        {
          label: "Get the best one there is",
          effects: { money: -0.12 * MILLION, mood: { office: 6 } },
          result: "There is now a queue outside the office, just to look.",
        },
        {
          label: `Ask ${save.people["pit-crew"].name} to fix it`,
          effects: { mood: { office: 2, pitCrew: -2 } },
          result: "Fixed in 2.4 seconds. They would like to be asked nicely.",
        },
        {
          label: "It builds character",
          effects: { mood: { office: -5 } },
          result: "It does. Not the kind you want.",
        },
      ],
    }),
  },
  {
    id: "young-fan",
    weight: 1,
    write: ({ save, rng }) => {
      const id = pick(team(save).driverIds, rng);
      const track = CALENDAR_2026.at(save.racesCompleted)!;
      return {
        from: "Mila, aged 9",
        title: "A letter with a drawing",
        text: `Mila has drawn your car, with flames. She will be at the ${track.grandPrix} and asks whether ${nameOf(save, id)} could wave.`,
        choices: [
          {
            label: "Invite her to the garage",
            effects: { reputation: 1, drivers: { [id]: 3 } },
            result: "She told the strategist to stop earlier. She had a point.",
          },
          {
            label: "Send a signed cap",
            effects: { drivers: { [id]: 1 } },
            result: "She sent a second drawing. There are more flames.",
          },
          {
            label: "Put the letter on the pile",
            effects: {},
            result: "It is a big pile.",
          },
        ],
      };
    },
  },
];
