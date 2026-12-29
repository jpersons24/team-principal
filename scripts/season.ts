import { parseArgs } from "node:util";
import { DRIVER_POOL, RACE_DRIVERS } from "../src/data/drivers.ts";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "../src/data/teams.ts";
import { CALENDAR_2026 } from "../src/data/tracks.ts";
import type { RaceReport } from "../src/sim/race-types.ts";
import { simulateSeason, standings } from "../src/sim/season.ts";

const { values } = parseArgs({
  options: {
    seed: { type: "string", default: "2026" },
    race: { type: "string" },
    stats: { type: "string" },
  },
});

function wholeNumber(name: string, text: string, max = 2 ** 32 - 1): number {
  const value = Number(text);
  if (!Number.isInteger(value) || value < 0 || value > max) {
    console.error(`--${name} must be a whole number from 0 to ${max}.`);
    process.exit(1);
  }
  return value;
}

const seed = wholeNumber("seed", values.seed);
const drivers = [...RACE_DRIVERS, ...DRIVER_POOL];
const teams = [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM];
const driverName = new Map(drivers.map((d) => [d.id, d.name]));
const teamName = new Map(teams.map((t) => [t.id, t.name]));

const runSeason = (seasonSeed: number) =>
  simulateSeason({
    seed: seasonSeed,
    teams,
    drivers,
    calendar: CALENDAR_2026,
    playerTeamId: SAMPLE_PLAYER_TEAM.id,
  });

function printRace(race: RaceReport): void {
  const track = CALENDAR_2026.find((t) => t.id === race.trackId)!;
  console.log(`\n${track.grandPrix}, ${track.laps} laps, seed ${race.seed}`);
  console.table(
    race.results.map((r) => ({
      pos: r.position,
      driver: driverName.get(r.driverId),
      team: teamName.get(r.teamId),
      grid: r.grid,
      gap:
        r.retired ??
        (r.lapsDown > 0 ? `+${r.lapsDown} lap` : `+${r.gap.toFixed(1)}`),
      stops: r.stops,
      points: r.points,
    })),
  );
  console.table(
    race.incidents.map((i) => ({
      lap: i.lap,
      kind: i.kind,
      drivers: i.driverIds.map((id) => driverName.get(id)).join(", "),
      cause: i.cause,
      decision: i.decision ?? "",
    })),
  );
}

function printStandings(races: RaceReport[], perSeason = 1): void {
  for (const [key, names] of [
    ["teamId", teamName],
    ["driverId", driverName],
  ] as const) {
    console.table(
      standings(races, key).map((s) => ({
        name: names.get(s.id),
        points: Math.round(s.points / perSeason),
        wins: Number((s.wins / perSeason).toFixed(1)),
      })),
    );
  }
}

function printStats(seasons: number): void {
  const races = Array.from({ length: seasons }, (_, i) =>
    runSeason(seed + i),
  ).flatMap((season) => season.races);
  const perRace = (count: (race: RaceReport) => number) =>
    (races.reduce((sum, r) => sum + count(r), 0) / races.length).toFixed(2);
  const share = (test: (race: RaceReport) => boolean) =>
    `${Math.round((races.filter(test).length / races.length) * 100)}%`;
  const player = (race: RaceReport) =>
    race.results.filter((r) => r.teamId === SAMPLE_PLAYER_TEAM.id);
  const playerFinish = (race: RaceReport, position: number) =>
    player(race).some((r) => !r.retired && r.position <= position);

  console.log(`${races.length} races over ${seasons} seasons`);
  console.table({
    "Retirements per race": perRace(
      (r) => r.results.filter((x) => x.retired).length,
    ),
    "Stops per finisher": perRace((r) => {
      const finishers = r.results.filter((x) => !x.retired);
      return finishers.reduce((s, x) => s + x.stops, 0) / finishers.length;
    }),
    "Races with a safety car": share((r) =>
      r.conditions.some((c) => c.safetyCar),
    ),
    "Races with rain": share((r) => r.conditions.some((c) => c.rain > 0)),
    "Won from pole": share((r) => r.results[0].grid === 1),
    "Gap to second (s)": perRace((r) => r.results[1].gap),
    "Player decisions per race": perRace(
      (r) =>
        r.incidents.filter(
          (i) =>
            i.options.length > 0 &&
            player(r).some((p) => p.driverId === i.driverIds[0]),
        ).length,
    ),
    "Player in the top 15": share((r) => playerFinish(r, 15)),
    "Player in the points": share((r) => playerFinish(r, 10)),
  });
  console.log("\nAverage season");
  printStandings(races, seasons);
}

if (values.stats !== undefined) {
  printStats(Math.max(1, wholeNumber("stats", values.stats, 1000)));
} else {
  const { races } = runSeason(seed);
  if (values.race !== undefined) {
    const round = wholeNumber("race", values.race, races.length);
    if (round === 0) {
      console.error(`--race must be from 1 to ${races.length}.`);
      process.exit(1);
    }
    printRace(races[round - 1]);
  } else {
    console.table(
      races.map((race, i) => ({
        round: i + 1,
        race: CALENDAR_2026[i].grandPrix,
        winner: driverName.get(race.results[0].driverId),
        retirements: race.results.filter((r) => r.retired).length,
        "player best": Math.min(
          ...race.results
            .filter((r) => r.teamId === SAMPLE_PLAYER_TEAM.id)
            .map((r) => r.position),
        ),
      })),
    );
    printStandings(races);
  }
}
