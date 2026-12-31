import {
  PRIZE_MONEY,
  REPAIR_COST,
  RUNNING_COST_PER_RACE,
} from "../data/economy.ts";
import { FACILITIES } from "../data/facilities.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import type { RaceReport } from "../sim/race-types.ts";
import { developRivals, standings, type Standing } from "../sim/season.ts";
import type {
  CompletedRace,
  MoneyLine,
  ResultRow,
  SaveGame,
  SponsorContract,
} from "../sim/types.ts";
import { learnFromRace } from "./driver-form.ts";
import {
  buildOn,
  developCar,
  facilityUpkeep,
  researchFrom,
  researchTotal,
} from "./facilities.ts";
import { trainOn } from "./training.ts";

/** The last place that scores points. */
const POINTS_PLACE = 10;

export const racesToGo = (save: SaveGame) =>
  CALENDAR_2026.length - save.racesCompleted;

export const isSeasonOver = (save: SaveGame) => racesToGo(save) <= 0;

/** How many finishes were good enough. Both cars can count. */
const finishesWithin = (own: ResultRow[], position: number) =>
  own.filter((row) => !row.retired && row.position <= position).length;

function repairs(own: ResultRow[], report: RaceReport): number {
  const isOwn = (id: string) => own.some((row) => row.driverId === id);
  return report.incidents.reduce((sum, { kind, driverIds: [id] }) => {
    if (kind !== "crash" && kind !== "breakdown" && kind !== "damage") {
      return sum;
    }
    return isOwn(id) ? sum + REPAIR_COST[kind] : sum;
  }, 0);
}

/** One race less on a contract. It renews by itself if the target was met. */
function afterRace(
  contract: SponsorContract,
  own: ResultRow[],
): { contract: SponsorContract | null; news: string | null } {
  const { sponsor, renewalCondition, lengthInRaces } = contract;
  const racesLeft = contract.racesLeft - 1;
  const targetHits =
    contract.targetHits + finishesWithin(own, renewalCondition.position);
  if (racesLeft > 0) {
    return { contract: { ...contract, racesLeft, targetHits }, news: null };
  }
  if (targetHits >= renewalCondition.times) {
    return {
      contract: { ...contract, racesLeft: lengthInRaces, targetHits: 0 },
      news: `${sponsor} renewed for ${lengthInRaces} more races, as you met their target.`,
    };
  }
  return {
    contract: null,
    news: `${sponsor} left at the end of their contract, as you missed their target.`,
  };
}

/** Makes a race count: money in and out, sponsors, and the rivals’ progress. */
export function settleRace(save: SaveGame, report: RaceReport): SaveGame {
  if (isSeasonOver(save)) throw new Error("The season is over.");
  const round = save.racesCompleted + 1;
  const nameOf = new Map(save.drivers.map((d) => [d.id, d.name]));
  const own = report.results.filter((r) => r.teamId === save.playerTeamId);
  const money: MoneyLine[] = [];

  money.push({
    label: "Prize money",
    amount: own.reduce(
      (sum, r) => sum + (r.retired ? 0 : PRIZE_MONEY[r.position - 1]),
      0,
    ),
  });
  for (const { sponsor, payPerRace, bonus } of save.sponsors) {
    money.push({ label: sponsor, amount: payPerRace });
    if (finishesWithin(own, bonus.target.position) >= bonus.target.times) {
      money.push({ label: `${sponsor} bonus`, amount: bonus.amount });
    }
  }
  money.push({ label: "Running costs", amount: -RUNNING_COST_PER_RACE });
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

  const sponsors = save.sponsors.map((contract) => afterRace(contract, own));
  const track = CALENDAR_2026[round - 1];
  const research = researchFrom(save, report.results, track);
  const { facilities, builds, finished } = buildOn(save);
  const balance = save.balance + total(money);
  // The workshop as it was during the race, not what has just opened.
  const teams = save.teams.map((team) =>
    team.id === save.playerTeamId
      ? developCar(team, save.facilities.development)
      : team,
  );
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
  const race: CompletedRace = {
    trackId: report.trackId,
    results: report.results,
    money,
    balance,
    research,
    sponsorNews: sponsors.flatMap(({ news }) => news ?? []),
    facilityNews: finished.map((id) => {
      const { name, levels } = FACILITIES[id];
      return `${name}: ${levels[facilities[id]].name.toLowerCase()} is ready.`;
    }),
    ratingChanges: [...ratingChanges, ...fromTraining],
  };
  return {
    ...save,
    ...trained,
    version: save.version + 1,
    racesCompleted: round,
    balance,
    research: save.research + researchTotal(research),
    facilities,
    builds,
    sponsors: sponsors.flatMap(({ contract }) => contract ?? []),
    teams:
      round < CALENDAR_2026.length
        ? developRivals(teams, save.seed, round, save.playerTeamId)
        : teams,
    races: [...save.races, race],
  };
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
