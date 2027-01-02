import type { RaceReport, RaceSetup } from "./race-types.ts";
import { simulateRace } from "./race.ts";
import { gaussian, rngFor } from "./rng.ts";
import { tuning } from "./tuning.ts";
import type { Driver, RaceEntry, Team, Track } from "./types.ts";

export interface SeasonSetup {
  seed: number;
  teams: Team[];
  drivers: Driver[];
  calendar: Track[];
  playerTeamId?: string;
  /** Runs each race, for a team that does not just follow the advice. */
  runRace?: (setup: RaceSetup) => RaceReport;
}

export interface Standing {
  id: string;
  points: number;
  wins: number;
  /** How often each finishing position was reached, best first. */
  finishes: number[];
}

export interface SeasonReport {
  races: RaceReport[];
  driverStandings: Standing[];
  teamStandings: Standing[];
}

/** Every score starts here; morale changes arrive with the management systems. */
const STARTING_MORALE = 60;

/** Gives every season its own luck. The first one keeps the seed as it is. */
export const yearSeed = (seed: number, season: number): number =>
  season === 2026 ? seed : Math.floor(rngFor(seed, 400, season)() * 2 ** 32);

export function raceSeed(seasonSeed: number, round: number): number {
  return Math.floor(rngFor(seasonSeed, 100, round)() * 2 ** 32);
}

export function createEntries(teams: Team[], drivers: Driver[]): RaceEntry[] {
  const byId = new Map(drivers.map((d) => [d.id, d]));
  return teams.flatMap((team) =>
    team.driverIds.map((id, seat): RaceEntry => {
      const driver = byId.get(id);
      if (!driver) throw new Error(`${team.name} has no driver "${id}".`);
      return {
        driver,
        teamId: team.id,
        car: team.car,
        strategist: team.staff.strategist,
        raceEngineer: team.staff.raceEngineers[seat],
        pitCrew: team.staff.pitCrew,
        morale: STARTING_MORALE,
      };
    }),
  );
}

/** Rivals bring small upgrades all season, some better than others. */
export function developRivals(
  teams: Team[],
  seed: number,
  round: number,
  playerTeamId?: string,
): Team[] {
  return teams.map((team, index) => {
    if (team.id === playerTeamId) return team;
    const rng = rngFor(seed, 101, round, index);
    const improve = (rating: number) =>
      Math.min(
        99,
        rating +
          Math.max(0, tuning.rivalGain + gaussian(rng) * tuning.rivalSpread),
      );
    const { aero, engine, reliability } = team.car;
    return {
      ...team,
      car: { aero: improve(aero), engine, reliability: improve(reliability) },
    };
  });
}

export function standings(
  races: Pick<RaceReport, "results">[],
  key: "driverId" | "teamId",
): Standing[] {
  const table = new Map<string, Standing>();
  for (const row of races.flatMap((race) => race.results)) {
    const id = row[key];
    const entry = table.get(id) ?? { id, points: 0, wins: 0, finishes: [] };
    table.set(id, entry);
    entry.points += row.points;
    if (row.retired) continue;
    if (row.position === 1) entry.wins++;
    const i = row.position - 1;
    entry.finishes[i] = (entry.finishes[i] ?? 0) + 1;
  }
  // Ties go to the most wins, then the most second places, and so on.
  return [...table.values()].sort((a, b) => {
    if (a.points !== b.points) return b.points - a.points;
    const length = Math.max(a.finishes.length, b.finishes.length);
    for (let i = 0; i < length; i++) {
      const difference = (b.finishes[i] ?? 0) - (a.finishes[i] ?? 0);
      if (difference !== 0) return difference;
    }
    return 0;
  });
}

export function simulateSeason(setup: SeasonSetup): SeasonReport {
  let { teams } = setup;
  const player = teams.find((team) => team.id === setup.playerTeamId);
  const runRace = setup.runRace ?? simulateRace;
  const races = setup.calendar.map((track, i) => {
    if (i > 0) teams = developRivals(teams, setup.seed, i, setup.playerTeamId);
    return runRace({
      seed: raceSeed(setup.seed, i + 1),
      track,
      entries: createEntries(teams, setup.drivers),
      playerDriverIds: player?.driverIds,
    });
  });
  return {
    races,
    driverStandings: standings(races, "driverId"),
    teamStandings: standings(races, "teamId"),
  };
}
