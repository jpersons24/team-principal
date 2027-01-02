import {
  AFTER_WINTER,
  CREW_MOOD,
  DEVELOPMENT_MORALE,
  DRIVER_MORALE,
  ENGINEER_MOOD,
  FADING,
  HAPPY,
  LEARNING_MOOD,
  NEW_BUILDING,
  OFFICE_MORALE,
  PIT_CREW_MORALE,
  RACE_TEAM_MORALE,
  RESULT_MORALE,
  STRATEGIST_MOOD,
  TEACHING_MOOD,
  UNHAPPY,
  type MoodEffect,
} from "../data/morale.ts";
import { CAR_PARTS } from "../data/car-parts.ts";
import { PRACTICE, SIMULATOR } from "../data/facilities.ts";
import { COOL_HEAD, CREW_TRAINING } from "../data/staff.ts";
import { STARTING_MORALE } from "../data/economy.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import { CONTACT, DISQUALIFIED, MISTAKES } from "../sim/race.ts";
import type { RaceReport } from "../sim/race-types.ts";
import type {
  FacilityId,
  MoneyLine,
  MoraleChange,
  MoraleReason,
  PartResult,
  RaceRecord,
  RaceEntry,
  Rating,
  ResultRow,
  SaveGame,
  StaffRole,
} from "../sim/types.ts";
import { partBlock, partInfo } from "./car-parts.ts";
import { costPerRace } from "./facilities.ts";
import { racesFunded } from "./opening.ts";

// Everyone in the team has a mood, from 0 to 100. Good and bad days move it
// after every race, and each move comes with a reason for the player to see.

type Morale = SaveGame["morale"];

const limit = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));

/** Out through a crash, at once or from the damage. */
const crashed = ({ retired }: ResultRow) =>
  retired !== null &&
  (["Crash", ...MISTAKES].includes(retired) || retired.startsWith(CONTACT));

// What a mood does

export const moodEffect = (score: Rating, effect: MoodEffect): number =>
  score >= HAPPY ? effect.happy : score < UNHAPPY ? effect.unhappy : 0;

/** One of the player's cars, with what the mood does to its race. */
export function withMorale(
  entry: RaceEntry,
  morale: Morale,
  practice = 0,
): RaceEntry {
  const moved = (rating: Rating, score: Rating, effect: MoodEffect) =>
    limit(rating + moodEffect(score, effect), 0, Math.max(rating, 99));
  return {
    ...entry,
    morale: morale.drivers[entry.driver.id] ?? entry.morale,
    pitCrew: moved(
      entry.pitCrew,
      morale.pitCrew,
      practice >= PRACTICE.pressure.level
        ? { ...CREW_MOOD, unhappy: 0 }
        : CREW_MOOD,
    ),
    strategist: moved(entry.strategist, morale.raceTeam, STRATEGIST_MOOD),
    raceEngineer: moved(entry.raceEngineer, morale.raceTeam, ENGINEER_MOOD),
  };
}

/** How fast a driver learns from good races, 1 being normal. */
export const learningSpeed = (
  morale: Morale,
  driverId: string,
  simulator = 0,
): number =>
  1 +
  (simulator >= SIMULATOR.learning.level ? SIMULATOR.learning.by : 0) +
  moodEffect(morale.drivers[driverId] ?? STARTING_MORALE, LEARNING_MOOD) +
  moodEffect(morale.raceTeam, TEACHING_MOOD);

// How a race moves it

/** How often the player went along with the advice during a race, or not. */
export interface Calls {
  backed: number;
  overruled: number;
}

/** What is known about a race once everything else is settled. */
export interface RaceDay {
  report: RaceReport;
  record?: RaceRecord;
  calls?: Calls;
  /** The place the car should have managed. */
  expected: number;
  money: MoneyLine[];
  /** With all of the money in it. */
  balance: number;
  /** Sponsors after the race. */
  sponsors: SaveGame["sponsors"];
  partResults: PartResult[];
  /** Upgrades that were finished. */
  finished: FacilityId[];
}

const places = (count: number) =>
  `${Math.round(count)} ${Math.round(count) === 1 ? "place" : "places"}`;

/** Reasons that come from how far up the cars finished. */
function results(rows: ResultRow[], expected: number): MoraleReason[] {
  const finished = rows.filter((row) => !row.retired);
  if (finished.length === 0) return [];
  const better =
    expected -
    finished.reduce((sum, row) => sum + row.position, 0) / finished.length;
  return [
    {
      by: Math.round(
        limit(
          better * (better > 0 ? RESULT_MORALE.better : RESULT_MORALE.worse),
          RESULT_MORALE.worst,
          RESULT_MORALE.best,
        ),
      ),
      reason: `Finished ${places(Math.abs(better))} ${better > 0 ? "better" : "worse"} than the car should`,
    },
  ];
}

function celebration(rows: ResultRow[]): MoraleReason[] {
  const best = Math.min(
    ...rows.map((row) => (row.retired ? Infinity : row.position)),
  );
  if (best > 3) return [];
  return best === 1
    ? [{ by: RESULT_MORALE.win, reason: "Celebrated a win" }]
    : [{ by: RESULT_MORALE.podium, reason: "Celebrated a podium" }];
}

function driverReasons(
  save: SaveGame,
  driverId: string,
  own: ResultRow[],
  { expected, record, report }: RaceDay,
): MoraleReason[] {
  const row = own.find((r) => r.driverId === driverId)!;
  const mate = own.find((r) => r.driverId !== driverId);
  const reasons = [...results([row], expected), ...celebration([row])];
  if (row.retired === DISQUALIFIED) {
    reasons.push({ by: DRIVER_MORALE.crashed, reason: "Was disqualified" });
  } else if (crashed(row)) {
    reasons.push({ by: DRIVER_MORALE.crashed, reason: "Crashed out" });
  } else if (row.retired) {
    reasons.push({
      by: DRIVER_MORALE.brokeDown,
      reason: "The car did not last the race",
    });
  }
  if (!mate) return reasons;
  if (!row.retired && !mate.retired) {
    const won = row.position < mate.position;
    reasons.push({
      by: won ? DRIVER_MORALE.teammate : -DRIVER_MORALE.teammate,
      reason: won ? "Beat their teammate" : "Lost to their teammate",
    });
    if (won && save.driverContracts[mate.driverId]?.status === "number-one") {
      reasons.push({
        by: DRIVER_MORALE.aheadOfNumberOne,
        reason: "Was quicker than your number one driver",
      });
    }
  }
  // Either from the pit wall, or as the answer to a fight between the two.
  const gaveWay =
    record?.orders.some((o) => o.letPast?.[driverId]) ||
    report.incidents.some(
      (i) => i.decision === "team-order" && i.driverIds[0] === driverId,
    );
  if (gaveWay) {
    reasons.push({
      by: DRIVER_MORALE.letPast,
      reason: "Was told to let their teammate past",
    });
  }
  const trains = (id: string) => save.training.some((t) => t.driverId === id);
  if (trains(driverId) !== trains(mate.driverId)) {
    reasons.push(
      trains(driverId)
        ? { by: DRIVER_MORALE.training, reason: "Gets extra training" }
        : {
            by: -DRIVER_MORALE.training,
            reason: "Only their teammate gets training",
          },
    );
  }
  return reasons;
}

function developmentReasons(
  save: SaveGame,
  { partResults, finished }: RaceDay,
): MoraleReason[] {
  const name = (part: PartResult["part"]) => partInfo(part).name.toLowerCase();
  const reasons = partResults.map(({ part, gain }) =>
    gain > 0
      ? { by: DEVELOPMENT_MORALE.works, reason: `The ${name(part)} works` }
      : {
          by: DEVELOPMENT_MORALE.fails,
          reason: `The ${name(part)} did not work`,
        },
  );
  for (const { part, rushed } of save.partBuilds) {
    if (!rushed) continue;
    reasons.push({
      by: DEVELOPMENT_MORALE.rushing,
      reason: `Worked nights to rush the ${name(part)}`,
    });
  }
  if (save.partBuilds.length > 1) {
    reasons.push({
      by: DEVELOPMENT_MORALE.twoParts,
      reason: "Worked on two parts at once",
    });
  }
  // Only the player's choice, not a lack of money or research.
  if (
    save.partBuilds.length === 0 &&
    CAR_PARTS.some(({ id }) => !partBlock(save, id))
  ) {
    reasons.push({
      by: DEVELOPMENT_MORALE.idle,
      reason: "Had no part to work on",
    });
  }
  if (finished.includes("development")) {
    reasons.push({ by: NEW_BUILDING, reason: "Moved into a better workshop" });
  }
  return reasons;
}

function raceTeamReasons(
  own: ResultRow[],
  { expected, calls }: RaceDay,
): MoraleReason[] {
  const reasons = [...results(own, expected), ...celebration(own)];
  if (own.every((row) => row.retired)) {
    reasons.push({
      by: RACE_TEAM_MORALE.bothOut,
      reason: "Neither car finished",
    });
  }
  const { backed, overruled } = calls ?? { backed: 0, overruled: 0 };
  if (overruled >= RACE_TEAM_MORALE.calls && overruled > backed) {
    reasons.push({
      by: RACE_TEAM_MORALE.overruled,
      reason: `You went against their advice ${overruled} times`,
    });
  } else if (backed >= RACE_TEAM_MORALE.calls && backed > overruled) {
    reasons.push({
      by: RACE_TEAM_MORALE.backed,
      reason: "You trusted their advice",
    });
  }
  return reasons;
}

function pitCrewReasons(
  save: SaveGame,
  own: ResultRow[],
  { report, finished }: RaceDay,
): MoraleReason[] {
  const ids = own.map((row) => row.driverId);
  const stops = report.pitStops.filter((s) => ids.includes(s.driverId));
  const slow = stops.filter((s) => s.error).length;
  const reasons = celebration(own);
  if (slow > 0) {
    reasons.push({
      by: Math.max(PIT_CREW_MORALE.worst, slow * PIT_CREW_MORALE.slowStop),
      reason: slow === 1 ? "Botched a stop" : `Botched ${slow} stops`,
    });
  } else if (stops.length > 0) {
    reasons.push({
      by: PIT_CREW_MORALE.cleanStops,
      reason: "Every stop went well",
    });
  }
  const crashes = own.filter(crashed).length;
  if (crashes > 0) {
    reasons.push({
      by: crashes * PIT_CREW_MORALE.crash,
      reason:
        crashes === 1 ? "Has a car to rebuild" : "Has two cars to rebuild",
    });
  }
  if (save.crewTraining > 0) {
    reasons.push({
      by: CREW_TRAINING.mood,
      reason: "Had extra practice every evening",
    });
  }
  if (finished.includes("practice")) {
    reasons.push({
      by: NEW_BUILDING,
      reason: "Got a better place to practice",
    });
  }
  return reasons;
}

function officeReasons(
  save: SaveGame,
  { money, balance, sponsors }: RaceDay,
): MoraleReason[] {
  const reasons: MoraleReason[] = [];
  const bonuses = money.filter((line) =>
    save.sponsors.some((s) => line.label === `${s.sponsor} bonus`),
  ).length;
  if (bonuses > 0) {
    reasons.push({
      by: bonuses * OFFICE_MORALE.bonus,
      reason: bonuses === 1 ? "Won a sponsor bonus" : "Won sponsor bonuses",
    });
  } else if (save.sponsors.length > 0) {
    reasons.push({
      by: OFFICE_MORALE.noBonus,
      reason: "Missed every sponsor bonus",
    });
  }
  const toGo = CALENDAR_2026.length - save.racesCompleted - 1;
  const funded = racesFunded(balance, sponsors, toGo, costPerRace(save));
  if (balance < 0) {
    reasons.push({ by: OFFICE_MORALE.debt, reason: "The team is in debt" });
  } else if (save.rescue) {
    reasons.push({
      by: OFFICE_MORALE.debt,
      reason: `Lives on money from ${save.rescue.investor}`,
    });
  } else if (funded < Math.min(OFFICE_MORALE.races, toGo)) {
    reasons.push({
      by: OFFICE_MORALE.shortOfMoney,
      reason: "Money is running out",
    });
  }
  return reasons;
}

/** Moves a score, and lets what was there fade a little. */
function move(score: Rating, reasons: MoraleReason[]) {
  const counted = reasons.filter(({ by }) => by !== 0);
  const fading = Math.trunc(
    (STARTING_MORALE - score) *
      (score < STARTING_MORALE ? FADING.bad : FADING.good),
  );
  if (fading !== 0) {
    counted.push({
      by: fading,
      reason:
        fading > 0
          ? "Is putting bad days behind them"
          : "The joy is wearing off",
    });
  }
  const now = limit(
    counted.reduce((sum, { by }) => sum + by, score),
    0,
    100,
  );
  return { now, by: now - score, reasons: counted };
}

/** Someone with a cool head takes the edge off a bad race. */
function calmed(
  { people }: SaveGame,
  roles: StaffRole[],
  reasons: MoraleReason[],
): MoraleReason[] {
  const calm = roles.find((role) => people[role].trait === "steady");
  const sum = reasons.reduce((total, { by }) => total + by, 0);
  if (!calm || sum >= 0) return reasons;
  return [
    ...reasons,
    {
      by: Math.min(COOL_HEAD, -sum),
      reason: `Kept calm by ${people[calm].name}`,
    },
  ];
}

/** What a race did to the mood of everyone in the team. */
export function moraleAfterRace(
  save: SaveGame,
  day: RaceDay,
): { morale: Morale; moraleChanges: MoraleChange[] } {
  const own = day.report.results.filter((r) => r.teamId === save.playerTeamId);
  const moraleChanges: MoraleChange[] = [];
  const after = (
    who: Pick<MoraleChange, "group" | "driverId">,
    score: Rating,
    reasons: MoraleReason[],
  ): Rating => {
    const { now, ...change } = move(score, reasons);
    if (change.reasons.length > 0) moraleChanges.push({ ...who, ...change });
    return now;
  };
  const { morale } = save;
  const drivers = { ...morale.drivers };
  for (const { driverId } of own) {
    drivers[driverId] = after(
      { group: "driver", driverId },
      drivers[driverId] ?? STARTING_MORALE,
      driverReasons(save, driverId, own, day),
    );
  }
  return {
    morale: {
      drivers,
      raceTeam: after(
        { group: "raceTeam" },
        morale.raceTeam,
        calmed(
          save,
          ["strategist", "engineer-1", "engineer-2"],
          raceTeamReasons(own, day),
        ),
      ),
      pitCrew: after(
        { group: "pitCrew" },
        morale.pitCrew,
        calmed(save, ["pit-crew"], pitCrewReasons(save, own, day)),
      ),
      development: after(
        { group: "development" },
        morale.development,
        developmentReasons(save, day),
      ),
      office: after(
        { group: "office" },
        morale.office,
        officeReasons(save, day),
      ),
    },
    moraleChanges,
  };
}

/** A winter away makes good and bad days feel further off. */
export const rested = (score: Rating): Rating =>
  Math.round(STARTING_MORALE + (score - STARTING_MORALE) * AFTER_WINTER);
