import { describe, expect, it } from "vitest";
import { STARTING_MORALE } from "@/data/economy";
import { UNHAPPY } from "@/data/morale";
import { CALENDAR_2026 } from "@/data/tracks";
import { DISQUALIFIED, simulateRace } from "@/sim/race";
import type { Incident, PitStopRow, RaceReport } from "@/sim/race-types";
import type { MoraleGroup, ResultRow, SaveGame } from "@/sim/types";
import { playGame, POLICIES } from "./autoplay";
import { startPart } from "./car-parts";
import { expectedPlace } from "./facilities";
import {
  learningSpeed,
  moraleAfterRace,
  rested,
  withMorale,
  type RaceDay,
} from "./morale";
import { createOffers } from "./offers";
import { createOpening, createSaveGame } from "./opening";
import { nextRace } from "./race-day";
import { settleRace } from "./settle";
import { appeal } from "./sponsors";

const offers = createOffers(7);
const START = createSaveGame({
  ...createOpening(7, "Test Racing"),
  sponsor: offers.sponsors[2].id,
  engine: offers.engines[2].supplier,
  director: offers.directors[2].name,
  drivers: [offers.drivers[6].driver.id, offers.drivers[7].driver.id],
});
const team = START.teams.find((t) => t.id === START.playerTeamId)!;
const [first, second] = team.driverIds;
const expected = expectedPlace(START.teams, team.id, CALENDAR_2026[0]);
/** Cannot develop anything, so nobody in the workshop is idle by choice. */
const QUIET: SaveGame = { ...START, research: 0 };

type Finish = number | string;

function day(
  [a, b]: [Finish, Finish],
  change: Partial<RaceDay> & {
    incidents?: Partial<Incident>[];
    pitStops?: Partial<PitStopRow>[];
  } = {},
): RaceDay {
  const row = (driverId: string, finish: Finish) =>
    ({
      driverId,
      teamId: team.id,
      position: typeof finish === "number" ? finish : 24,
      retired: typeof finish === "number" ? null : finish,
    }) as ResultRow;
  const { incidents = [], pitStops = [], ...rest } = change;
  return {
    report: {
      results: [row(first, a), row(second, b)],
      incidents,
      pitStops,
    } as unknown as RaceReport,
    expected,
    money: [],
    balance: 200_000_000,
    sponsors: START.sponsors,
    partResults: [],
    finished: [],
    ...rest,
  };
}

const withScores = (score: number): SaveGame => ({
  ...QUIET,
  morale: {
    drivers: { [first]: score, [second]: score },
    development: score,
    raceTeam: score,
    pitCrew: score,
    office: score,
  },
});

/** What happened to one score, and the reasons for it. */
function change(
  save: SaveGame,
  raceDay: RaceDay,
  group: MoraleGroup,
  driverId?: string,
) {
  const found = moraleAfterRace(save, raceDay).moraleChanges.find(
    (c) => c.group === group && c.driverId === driverId,
  );
  return {
    by: found?.by ?? 0,
    reasons: found?.reasons.map((r) => r.reason) ?? [],
  };
}

describe("a driver's mood", () => {
  const driver = (raceDay: RaceDay, save = QUIET, id = first) =>
    change(save, raceDay, "driver", id);

  it("goes by what the car should manage, not by the place", () => {
    const good = driver(day([expected - 4, expected - 3]));
    const bad = driver(day([expected + 2, expected + 1]));
    expect(good.by).toBeGreaterThan(0);
    expect(good.reasons).toContain(
      "Finished 4 places better than the car should",
    );
    expect(bad.by).toBeLessThan(0);
  });

  it("drops when the car lets them down, and less for their own crash", () => {
    const broken = driver(day(["Engine", expected]));
    const crashed = driver(day(["Crash", expected]));
    expect(broken.by).toBeLessThan(crashed.by);
    expect(crashed.by).toBeLessThan(0);
    expect(driver(day([DISQUALIFIED, expected])).reasons).toEqual([
      "Was disqualified",
    ]);
  });

  it("depends on how they are treated next to their teammate", () => {
    const usual = driver(day([expected, expected + 1]));
    expect(usual.reasons).toContain("Beat their teammate");
    const order = { decision: "team-order", driverIds: [first] } as const;
    const ordered = driver(
      day([expected, expected + 1], {
        incidents: [{ ...order, driverIds: [first] }],
      }),
    );
    expect(ordered.by).toBeLessThan(usual.by);

    const numberTwo: SaveGame = {
      ...QUIET,
      driverContracts: {
        ...QUIET.driverContracts,
        [second]: { ...QUIET.driverContracts[second], status: "number-one" },
      },
    };
    expect(driver(day([expected, expected + 1]), numberTwo).by).toBeLessThan(
      usual.by,
    );

    const trained: SaveGame = {
      ...QUIET,
      training: [{ driverId: second, rating: "pace", racesLeft: 2 }],
    };
    const jealous = driver(day([expected, expected + 1]), trained);
    expect(jealous.by).toBeLessThan(usual.by);
    expect(jealous.reasons).toContain("Only their teammate gets training");
  });
});

describe("the mood of the rest of the team", () => {
  const usual: [Finish, Finish] = [expected, expected];

  it("rises in the workshop with parts that work, and falls with the rest", () => {
    const workshop = (gain: number) =>
      change(
        QUIET,
        day(usual, { partResults: [{ part: "floor", gain }] }),
        "development",
      ).by;
    expect(workshop(3)).toBeGreaterThan(0);
    expect(workshop(0)).toBeLessThan(0);

    const rich = { ...START, research: 1000, balance: 50_000_000 };
    const at = (save: SaveGame) => change(save, day(usual), "development");
    expect(at(rich).reasons).toEqual(["Had no part to work on"]);
    expect(at(QUIET).reasons).toEqual([]);
    expect(at(startPart(rich, "floor")).by).toBe(0);
    expect(at(startPart(rich, "floor", true)).by).toBeLessThan(-3);
  });

  it("depends on whether the player listens to the race team", () => {
    const team = (backed: number, overruled: number) =>
      change(QUIET, day(usual, { calls: { backed, overruled } }), "raceTeam")
        .by;
    expect(team(4, 1)).toBeGreaterThan(0);
    expect(team(1, 4)).toBeLessThan(0);
    expect(team(0, 1)).toBe(0);
  });

  it("falls in the pit crew after a slow stop", () => {
    const crew = (...errors: boolean[]) =>
      change(
        QUIET,
        day(usual, {
          pitStops: errors.map((error) => ({ driverId: first, error })),
        }),
        "pitCrew",
      ).by;
    expect(crew(false, false)).toBeGreaterThan(0);
    expect(crew(false, true)).toBeLessThan(0);
    expect(crew(true, true)).toBeLessThan(crew(false, true));
  });

  it("follows the money in the office", () => {
    const [{ sponsor }] = QUIET.sponsors;
    const bonus = [{ label: `${sponsor} bonus`, amount: 1 }];
    const office = (balance: number, money = bonus) =>
      change(QUIET, day(usual, { balance, money }), "office").by;
    expect(office(200_000_000)).toBeGreaterThan(0);
    expect(office(200_000_000, [])).toBeLessThan(0);
    expect(office(1_000_000)).toBeLessThan(0);
    expect(office(-1)).toBeLessThan(office(1_000_000));
  });
});

it("adds up, and stays between 0 and 100", () => {
  for (const score of [0, 3, 30, 60, 97, 100]) {
    for (const places of [
      [1, 2],
      ["Engine", 24],
      [24, 24],
    ] as const) {
      const save = withScores(score);
      const { morale, moraleChanges } = moraleAfterRace(save, day([...places]));
      for (const { group, driverId, by, reasons } of moraleChanges) {
        const now =
          group === "driver" ? morale.drivers[driverId!] : morale[group];
        expect(now).toBe(score + by);
        expect(now).toBeGreaterThanOrEqual(0);
        expect(now).toBeLessThanOrEqual(100);
        const sum = reasons.reduce((total, r) => total + r.by, 0);
        if (now > 0 && now < 100) expect(sum).toBe(by);
      }
    }
  }
});

describe("what moods do", () => {
  const entry = nextRace(QUIET)!.entries.find((e) => e.driver.id === first)!;
  const at = (score: number) => withScores(score).morale;

  it("moves the crew, the strategist and the engineers", () => {
    for (const key of ["pitCrew", "strategist", "raceEngineer"] as const) {
      const [low, usual, high] = [20, 60, 90].map(
        (score) => withMorale(entry, at(score))[key],
      );
      expect(low).toBeLessThan(usual);
      expect(usual).toBe(entry[key]);
      expect(high).toBeGreaterThan(usual);
    }
  });

  it("gets to the grid", () => {
    const own = (save: SaveGame) =>
      nextRace(save)!.entries.find((e) => e.driver.id === first)!;
    expect(own(withScores(20)).pitCrew).toBeLessThan(
      own(withScores(60)).pitCrew,
    );
    expect(own(withScores(20)).morale).toBe(20);
  });

  it("changes how fast drivers learn", () => {
    const speed = (score: number) => learningSpeed(at(score), first);
    expect(speed(20)).toBeLessThan(1);
    expect(speed(60)).toBe(1);
    expect(speed(90)).toBeGreaterThan(1);

    const report = simulateRace(nextRace(QUIET)!);
    const progress = (score: number) => {
      const { driverForm } = settleRace(withScores(score), report);
      return [first, second]
        .flatMap((id) => Object.values(driverForm[id].progress))
        .filter((p) => p > 0)
        .reduce((sum, p) => sum + p, 0);
    };
    expect(progress(90)).toBeGreaterThan(progress(20));
  });

  it("changes what sponsors pay", () => {
    expect(appeal(withScores(20)).pay).toBeLessThan(appeal(withScores(90)).pay);
  });
});

describe("a losing streak", () => {
  it("hurts, has a floor, and is over after a few normal races", () => {
    let save = QUIET;
    const race = (places: [Finish, Finish]) => {
      const { morale } = moraleAfterRace(save, day(places));
      save = { ...save, morale };
    };
    for (let i = 0; i < 12; i++) race([expected + 5, expected + 5]);
    for (const score of [save.morale.raceTeam, save.morale.drivers[second]]) {
      expect(score).toBeLessThan(UNHAPPY);
      expect(score).toBeGreaterThan(0);
    }
    // The two take turns in beating each other.
    for (let i = 0; i < 4; i++) {
      race([expected, expected + 1]);
      race([expected + 1, expected]);
    }
    expect(save.morale.raceTeam).toBeGreaterThanOrEqual(UNHAPPY);
    expect(save.morale.drivers[first]).toBeGreaterThanOrEqual(UNHAPPY);
  });

  it("is half forgotten after the winter", () => {
    expect(rested(20)).toBe(40);
    expect(rested(STARTING_MORALE)).toBe(STARTING_MORALE);
    expect(rested(100)).toBe(80);
  });
});

it("moves over whole games, without getting stuck at an end", () => {
  const scores = { raceTeam: [], driver: [], development: [] } as Record<
    string,
    number[]
  >;
  for (const seed of [1, 2, 3]) {
    playGame(seed, POLICIES.balanced, 3, simulateRace, ({ morale }) => {
      scores.raceTeam.push(morale.raceTeam);
      scores.development.push(morale.development);
      scores.driver.push(...Object.values(morale.drivers));
    });
  }
  for (const list of Object.values(scores)) {
    const average = list.reduce((sum, s) => sum + s, 0) / list.length;
    expect(average).toBeGreaterThan(45);
    expect(average).toBeLessThan(75);
    expect(Math.max(...list) - Math.min(...list)).toBeGreaterThan(15);
  }
}, 60_000);
