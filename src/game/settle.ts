import { PRIZE_MONEY, REPAIR_COST } from "../data/economy.ts";
import { FACILITIES } from "../data/facilities.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import type { RaceReport } from "../sim/race-types.ts";
import {
  developRivals,
  standings,
  yearSeed,
  type Standing,
} from "../sim/season.ts";
import type {
  CompletedRace,
  MoneyLine,
  RaceRecord,
  ResultRow,
  SaveGame,
} from "../sim/types.ts";
import { developParts } from "./car-parts.ts";
import { learnFromRace } from "./driver-form.ts";
import {
  buildOn,
  developCar,
  facilityUpkeep,
  researchFrom,
  researchTotal,
} from "./facilities.ts";
import { happen, ignoreMessage } from "./events.ts";
import { moraleAfterRace, type Calls } from "./morale.ts";
import { prices, runningCost } from "./prices.ts";
import { rescueAfterRace } from "./rescue.ts";
import { finishesWithin, sponsorsAfterRace } from "./sponsors.ts";
import { staffAfterRace, wageBill } from "./staff.ts";
import { trainOn } from "./training.ts";

/** The last place that scores points. */
const POINTS_PLACE = 10;

export const racesToGo = (save: SaveGame) =>
  CALENDAR_2026.length - save.racesCompleted;

export const isSeasonOver = (save: SaveGame) => racesToGo(save) <= 0;

function repairs(own: ResultRow[], report: RaceReport): number {
  const isOwn = (id: string) => own.some((row) => row.driverId === id);
  return report.incidents.reduce((sum, { kind, driverIds: [id] }) => {
    if (kind !== "crash" && kind !== "breakdown" && kind !== "damage") {
      return sum;
    }
    return isOwn(id) ? sum + REPAIR_COST[kind] * prices.repairs : sum;
  }, 0);
}

/** Makes a race count: money in and out, sponsors, and the rivals’ progress. */
export function settleRace(
  before: SaveGame,
  report: RaceReport,
  /** Kept with the results, to see the whole race again later. */
  record?: RaceRecord,
  /** How the player took the advice they got during the race. */
  calls?: Calls,
): SaveGame {
  const save = ignoreMessage(before);
  if (isSeasonOver(save)) throw new Error("The season is over.");
  const round = save.racesCompleted + 1;
  const nameOf = new Map(save.drivers.map((d) => [d.id, d.name]));
  const own = report.results.filter((r) => r.teamId === save.playerTeamId);
  const money: MoneyLine[] = [];

  const prizeMoney = own.reduce(
    (sum, r) =>
      sum + (r.retired ? 0 : PRIZE_MONEY[r.position - 1] * prices.prizeMoney),
    0,
  );
  money.push({ label: "Prize money", amount: prizeMoney });
  for (const { sponsor, payPerRace, bonus } of save.sponsors) {
    money.push({ label: sponsor, amount: payPerRace });
    if (finishesWithin(own, bonus.target.position) >= bonus.target.times) {
      money.push({ label: `${sponsor} bonus`, amount: bonus.amount });
    }
  }
  money.push({ label: "Running costs", amount: -runningCost() });
  money.push({ label: "Staff wages", amount: -wageBill(save) });
  const upkeep = facilityUpkeep(save.facilities);
  if (upkeep > 0) money.push({ label: "Facilities", amount: -upkeep });
  const repairBill = repairs(own, report);
  if (repairBill > 0) money.push({ label: "Repairs", amount: -repairBill });
  for (const row of own) {
    if (row.retired || row.position > POINTS_PLACE) continue;
    const { pointsBonus } = save.driverContracts[row.driverId];
    money.push({
      label: `${nameOf.get(row.driverId)}’s points bonus`,
      amount: -pointsBonus,
    });
  }

  const deal = rescueAfterRace(
    save,
    own,
    prizeMoney,
    save.balance + total(money),
  );
  if (deal) money.push(...deal.lines);

  const { news: sponsorNews, ...sponsored } = sponsorsAfterRace(save, own);
  const track = CALENDAR_2026[round - 1];
  const research = researchFrom(save, report.results, track);
  const { facilities, builds, finished } = buildOn(save);
  const left = save.balance + total(money);
  // An investor pays to the cent, but sums of fractions do not add up to it.
  const balance = deal && Math.abs(left) < 1 ? 0 : left;
  const { car, partResults, ...developed } = developParts(
    save,
    save.teams.find((t) => t.id === save.playerTeamId)!.car,
  );
  // The workshop as it was during the race, not what has just opened.
  const teams = save.teams.map((team) =>
    team.id === save.playerTeamId
      ? developCar({ ...team, car }, save.facilities.development)
      : team,
  );
  const { staffChanges, ...staffed } = staffAfterRace({ ...save, teams });
  const { ratingChanges, ...learned } = learnFromRace(
    save,
    report,
    own.map((row) => row.driverId),
    track,
  );
  const { ratingChanges: fromTraining, ...trained } = trainOn({
    ...save,
    ...learned,
  });
  const { morale, moraleChanges } = moraleAfterRace(save, {
    report,
    record,
    calls,
    expected: research.expected,
    money,
    balance,
    sponsors: sponsored.sponsors,
    partResults,
    finished,
  });
  const race: CompletedRace = {
    trackId: report.trackId,
    results: report.results,
    money,
    balance,
    research,
    sponsorNews,
    facilityNews: finished.map((id) => {
      const { name, levels } = FACILITIES[id];
      return `${name}: ${levels[facilities[id]].name.toLowerCase()} is ready.`;
    }),
    ratingChanges: [...ratingChanges, ...fromTraining],
    partResults,
    staffChanges,
    moraleChanges,
    ...(record && { record }),
  };
  const after: SaveGame = {
    ...save,
    ...trained,
    ...sponsored,
    ...developed,
    ...staffed,
    ...(deal && { rescue: deal.rescue }),
    morale,
    version: save.version + 1,
    racesCompleted: round,
    balance,
    research: save.research + researchTotal(research),
    facilities,
    builds,
    teams:
      round < CALENDAR_2026.length
        ? developRivals(
            staffed.teams,
            yearSeed(save.seed, save.season),
            round,
            save.playerTeamId,
          )
        : staffed.teams,
    races: [...save.races, race],
  };
  return happen(after);
}

export const total = (money: MoneyLine[]) =>
  money.reduce((sum, line) => sum + line.amount, 0);

export interface Championship {
  teams: Standing[];
  drivers: Standing[];
  /** The player's place among the teams, or 0 before the first race. */
  place: number;
}

export function championship(save: SaveGame): Championship {
  // Everyone is on the table, also before the first race.
  const withAll = (key: "teamId" | "driverId", ids: string[]) => {
    const scored = standings(save.races, key);
    const missing = ids.filter((id) => !scored.some((s) => s.id === id));
    return [
      ...scored,
      ...missing.map((id) => ({ id, points: 0, wins: 0, finishes: [] })),
    ];
  };
  const teams = withAll(
    "teamId",
    save.teams.map((t) => t.id),
  );
  return {
    teams,
    drivers: withAll(
      "driverId",
      save.teams.flatMap((t) => t.driverIds),
    ),
    place:
      save.races.length === 0
        ? 0
        : teams.findIndex((t) => t.id === save.playerTeamId) + 1,
  };
}
