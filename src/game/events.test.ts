import { describe, expect, it } from "vitest";
import { INBOX_SIZE } from "@/data/events";
import { simulateRace } from "@/sim/race";
import { rngFor } from "@/sim/rng";
import type { EventEffects, InboxMessage, SaveGame } from "@/sim/types";
import { EVENTS, type EventView } from "./event-list";
import {
  answerMessage,
  applyEffects,
  canAnswer,
  happen,
  ignoreMessage,
  openMessage,
} from "./events";
import { createOffers } from "./offers";
import { createOpening, createSaveGame } from "./opening";
import { nextRace } from "./race-day";
import { settleRace } from "./settle";

function newSave(seed = 4): SaveGame {
  const offers = createOffers(seed);
  return {
    ...createSaveGame({
      ...createOpening(seed, "Test Racing"),
      sponsor: offers.sponsors[2].id,
      engine: offers.engines[2].supplier,
      director: offers.directors[2].name,
      drivers: [offers.drivers[6].driver.id, offers.drivers[7].driver.id],
    }),
    balance: 50_000_000,
  };
}
const raced = settleRace(newSave(), simulateRace(nextRace(newSave())!));
const { driverIds } = raced.teams.find((t) => t.id === raced.playerTeamId)!;

/** A team in so much trouble, and with so much luck, that anything can happen. */
function anything(): EventView {
  const save: SaveGame = {
    ...raced,
    morale: {
      development: 20,
      pitCrew: 20,
      raceTeam: 20,
      office: 20,
      drivers: Object.fromEntries(driverIds.map((id) => [id, 20])),
    },
    partBuilds: [{ part: "floor", races: 3, racesLeft: 2, gain: 1, risk: 0.1 }],
  };
  const [race] = save.races;
  const own = race.results.filter((r) => r.teamId === save.playerTeamId);
  own.forEach((row, i) =>
    Object.assign(row, { position: i + 1, retired: null }),
  );
  race.research.expected = 20;
  race.partResults = [{ part: "floor", gain: 0 }];
  race.moraleChanges = [
    {
      group: "pitCrew",
      by: -3,
      reasons: [{ by: -3, reason: "Botched a pit stop" }],
    },
  ];
  const quiet = {
    ...race,
    money: race.money.filter(({ label }) => !label.endsWith("bonus")),
  };
  return {
    save: { ...save, races: [quiet, quiet, quiet] },
    race: quiet,
    own,
    rng: rngFor(1, 1),
  };
}

const withMessage = (save: SaveGame, message: Partial<InboxMessage>) => ({
  ...save,
  inbox: [
    {
      event: "test",
      season: save.season,
      round: save.racesCompleted,
      from: "A",
      title: "B",
      text: "C",
      choices: [],
      ...message,
    },
    ...save.inbox,
  ],
});

describe("every event", () => {
  const view = anything();
  it.each(EVENTS)("$id has choices that work", ({ write }) => {
    const message = write(view);
    expect(message).not.toBeNull();
    const { choices } = message!;
    expect(choices.length).toBeGreaterThan(1);
    expect(new Set(choices.map((c) => c.label)).size).toBe(choices.length);
    const last = choices.at(-1)!;
    for (const effects of [last.effects, last.risk?.effects]) {
      // It also happens to those who have nothing left.
      expect(effects?.money ?? 0).toBeGreaterThanOrEqual(0);
    }
    const save = withMessage(view.save, message!);
    choices.forEach((_, i) => {
      const after = answerMessage(save, i);
      expect(openMessage(after)).toBeNull();
      expect(after.inbox[0].answer!.choice).toBe(i);
      const scores = [after.morale.office, after.morale.raceTeam];
      for (const score of scores) expect(score).toBeGreaterThanOrEqual(0);
    });
  });
});

describe("the inbox", () => {
  const costly: EventEffects = { money: -2_000_000, reputation: 1 };
  const save = withMessage(raced, {
    choices: [
      { label: "Pay", effects: costly, result: "Paid" },
      { label: "No", effects: { mood: { office: -5 } }, result: "Sad" },
    ],
  });

  it("pays for an answer, once", () => {
    const after = answerMessage(save, 0);
    expect(after.balance).toBe(save.balance - 2_000_000);
    expect(after.version).toBe(save.version + 1);
    expect(answerMessage(after, 0)).toBe(after);
  });

  it("refuses what the team cannot pay", () => {
    const poor = { ...save, balance: 1_000_000 };
    expect(canAnswer(poor, 0)).toBe(false);
    expect(answerMessage(poor, 0)).toBe(poor);
    expect(canAnswer(poor, 1)).toBe(true);
  });

  it("takes the last choice when the next race comes first", () => {
    const after = ignoreMessage(save);
    expect(after.morale.office).toBe(save.morale.office - 5);
    expect(after.inbox[0]).toMatchObject({
      ignored: true,
      answer: { choice: 1 },
    });
    const next = settleRace(save, simulateRace(nextRace(save)!));
    expect(next.inbox.find((m) => m.event === "test")!.ignored).toBe(true);
  });

  it("gives the same answer the same way every time", () => {
    const risky = withMessage(raced, {
      choices: [
        {
          label: "Try",
          effects: { research: 5 },
          result: "Good",
          risk: { chance: 0.5, effects: {}, result: "Bad" },
        },
      ],
    });
    expect(answerMessage(risky, 0)).toEqual(answerMessage(risky, 0));
  });

  it("puts someone else in the job of a person who leaves", () => {
    const after = applyEffects(raced, {
      staff: { role: "strategist", leaves: true },
    });
    expect(after.people.strategist.name).not.toBe(raced.people.strategist.name);
  });
});

it("stays quiet about half of the time, and never repeats itself soon", () => {
  let now = { ...raced, inbox: [] as InboxMessage[] };
  let count = 0;
  for (let round = 1; round < 22; round++) {
    now = happen({ ...ignoreMessage(now), racesCompleted: round });
    if (openMessage(now)?.round === round) count++;
  }
  expect(count).toBeGreaterThan(4);
  expect(count).toBeLessThan(18);
  expect(now.inbox.length).toBeLessThanOrEqual(INBOX_SIZE);
  now.inbox.forEach((message, i) => {
    const before = now.inbox
      .slice(i + 1)
      .find((m) => m.event === message.event);
    if (before) expect(message.round - before.round).toBeGreaterThanOrEqual(12);
  });
});
