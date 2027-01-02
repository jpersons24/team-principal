import {
  EVENT_CHANCE,
  EVENT_REST,
  INBOX_SIZE,
  STAND_IN,
  STAND_IN_NAMES,
} from "../data/events.ts";
import { STARTING_MORALE } from "../data/economy.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import { rngFor } from "../sim/rng.ts";
import { yearSeed } from "../sim/season.ts";
import type {
  EventEffects,
  InboxMessage,
  MoraleGroup,
  Rating,
  SaveGame,
} from "../sim/types.ts";
import { EVENTS } from "./event-list.ts";
import { roundTo } from "./random.ts";
import { setSkill, skillOf, usualWage, withoutBond } from "./staff.ts";

// Between races, something happens now and then. The player picks an answer in
// the inbox. If the next race comes first, the last choice happens by itself.

const limit = (value: number) => Math.max(0, Math.min(100, value));

/** The message that waits for an answer, if there is one. */
export const openMessage = ({ inbox }: SaveGame): InboxMessage | null =>
  inbox[0] && !inbox[0].answer ? inbox[0] : null;

/** Choices that cost more than the team has cannot be made. */
export const canAnswer = (save: SaveGame, choice: number): boolean => {
  const message = openMessage(save);
  const option = message?.choices[choice];
  if (!option) return false;
  const cost = -Math.min(
    option.effects.money ?? 0,
    option.risk?.effects.money ?? 0,
  );
  return cost <= 0 || save.balance >= cost;
};

function applyStaff(
  save: SaveGame,
  { role, skill = 0, wage = 1, leaves }: NonNullable<EventEffects["staff"]>,
): SaveGame {
  const person = save.people[role];
  if (leaves) {
    const level = Math.min(STAND_IN.skill, skillOf(save, role));
    return {
      ...save,
      teams: setSkill(save, role, level),
      bonds: withoutBond(save.bonds, role),
      people: {
        ...save.people,
        [role]: {
          name: STAND_IN_NAMES[role],
          wage: usualWage(role, level),
          trait: "none",
          experience: 0,
        },
      },
    };
  }
  return {
    ...save,
    teams: setSkill(save, role, skillOf(save, role) + skill),
    people: {
      ...save.people,
      [role]: { ...person, wage: roundTo(person.wage * wage, 5_000) },
    },
  };
}

export function applyEffects(save: SaveGame, effects: EventEffects): SaveGame {
  const morale = { ...save.morale, drivers: { ...save.morale.drivers } };
  for (const [group, by] of Object.entries(effects.mood ?? {})) {
    const key = group as Exclude<MoraleGroup, "driver">;
    morale[key] = limit(morale[key] + by);
  }
  for (const [id, by] of Object.entries(effects.drivers ?? {})) {
    // They may have left the team in the meantime.
    if (!(id in save.driverContracts)) continue;
    const now: Rating = morale.drivers[id] ?? STARTING_MORALE;
    morale.drivers[id] = limit(now + by);
  }
  const after: SaveGame = {
    ...save,
    balance: save.balance + (effects.money ?? 0),
    reputation: limit(save.reputation + (effects.reputation ?? 0)),
    research: save.research + (effects.research ?? 0),
    morale,
    partBuilds: effects.delay
      ? save.partBuilds.map((b) => ({
          ...b,
          races: b.races + effects.delay!,
          racesLeft: b.racesLeft + effects.delay!,
        }))
      : save.partBuilds,
  };
  return effects.staff ? applyStaff(after, effects.staff) : after;
}

function settleMessage(
  save: SaveGame,
  choice: number,
  ignored = false,
): SaveGame {
  const [message, ...older] = save.inbox;
  const { effects, result, risk } = message.choices[choice];
  const roll = rngFor(
    yearSeed(save.seed, message.season),
    271,
    message.round,
  )();
  const outcome = risk && roll < risk.chance ? risk : { effects, result };
  const answered: InboxMessage = {
    ...message,
    answer: { choice, effects: outcome.effects, result: outcome.result },
    ...(ignored && { ignored }),
  };
  return {
    ...applyEffects(save, outcome.effects),
    inbox: [answered, ...older],
  };
}

/** Answers the message that is waiting. Does nothing if it cannot be paid. */
export function answerMessage(save: SaveGame, choice: number): SaveGame {
  if (!canAnswer(save, choice)) return save;
  return { ...settleMessage(save, choice), version: save.version + 1 };
}

/** For when the next race comes first: what happens without an answer. */
export function ignoreMessage(save: SaveGame): SaveGame {
  const message = openMessage(save);
  return message ? settleMessage(save, message.choices.length - 1, true) : save;
}

const raceCount = (season: number, round: number) =>
  season * CALENDAR_2026.length + round;

/** Maybe something happens after a race. Never after the last one. */
export function happen(save: SaveGame): SaveGame {
  const { season, racesCompleted: round } = save;
  if (round >= CALENDAR_2026.length) return save;
  const rng = rngFor(yearSeed(save.seed, season), 270, round);
  if (rng() >= EVENT_CHANCE) return save;
  const race = save.races.at(-1)!;
  const own = race.results.filter((r) => r.teamId === save.playerTeamId);
  const now = raceCount(season, round);
  const recent = new Set(
    save.inbox
      .filter((m) => now - raceCount(m.season, m.round) < EVENT_REST)
      .map((m) => m.event),
  );
  const fitting = EVENTS.flatMap(({ id, weight, write }) => {
    if (recent.has(id)) return [];
    const message = write({ save, race, own, rng });
    return message ? [{ id, weight, message }] : [];
  });
  let left = rng() * fitting.reduce((sum, { weight }) => sum + weight, 0);
  const chosen = fitting.find(({ weight }) => (left -= weight) < 0);
  if (!chosen) return save;
  const message: InboxMessage = {
    event: chosen.id,
    season,
    round,
    ...chosen.message,
  };
  return { ...save, inbox: [message, ...save.inbox].slice(0, INBOX_SIZE) };
}
