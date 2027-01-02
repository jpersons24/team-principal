import { parseArgs } from "node:util";
import { DRIVER_POOL, RACE_DRIVERS } from "../src/data/drivers.ts";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "../src/data/teams.ts";
import { CALENDAR_2026 } from "../src/data/tracks.ts";
import {
  gameStats,
  playGame,
  POLICIES,
  POLICY_NAMES,
  type PolicyName,
} from "../src/game/autoplay.ts";
import type { RaceReport } from "../src/sim/race-types.ts";
import { simulateSeason, standings } from "../src/sim/season.ts";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function readOptions() {
  try {
    return parseArgs({
      options: {
        seed: { type: "string", default: "2026" },
        race: { type: "string" },
        stats: { type: "string" },
        manage: { type: "string" },
        seasons: { type: "string" },
        games: { type: "string" },
      },
    }).values;
  } catch (error) {
    return fail((error as Error).message);
  }
}

const values = readOptions();

function wholeNumber(
  name: string,
  text: string,
  max = 2 ** 32 - 1,
  min = 0,
): number {
  const value = Number(text);
  if (!Number.isInteger(value) || value < min || value > max) {
    fail(`--${name} must be a whole number from ${min} to ${max}.`);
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

const millions = (dollars: number) => Number((dollars / 1_000_000).toFixed(1));
const percent = (share: number) => `${Math.round(share * 100)}%`;

/** Plays the same games with each policy, and compares how they went. */
function printManaged(names: PolicyName[], games: number, seasons: number) {
  const rows = names.flatMap((name) =>
    gameStats(
      Array.from({ length: games }, (_, i) =>
        playGame(seed + i, POLICIES[name], seasons),
      ),
    ).map((stats) => ({ name, ...stats })),
  );
  console.log(
    `Games for each policy: ${games}. Seasons in each game: ${seasons}. Money in millions.`,
  );
  console.table(
    rows.map((r) => ({
      policy: r.name,
      season: r.season,
      games: r.games,
      place: Number(r.place.toFixed(1)),
      points: Math.round(r.points),
      money: millions(r.balance.median),
      low: millions(r.balance.low),
      high: millions(r.balance.high),
      "in debt": percent(r.inDebt),
      reputation: Math.round(r.reputation),
      "car at start": Number(r.carAtStart.toFixed(1)),
      "car at end": Number(r.carAtEnd.toFixed(1)),
    })),
  );
  console.log(
    "Place, points, reputation and car are averages, and money is the median after the last race. Car is in rating points above the average rival.",
  );
  console.log("\nWhere the money came from and went, on average");
  console.table(
    rows.map(({ name, season, flows }) => ({
      policy: name,
      season,
      sponsors: millions(flows.sponsors),
      prizes: millions(flows.prizes),
      "line-up": millions(flows.lineUp),
      parts: millions(flows.parts),
      facilities: millions(flows.facilities),
      training: millions(flows.training),
      staff: millions(flows.staff),
      events: millions(flows.events),
      rescue: millions(flows.rescue),
      races: millions(flows.races),
      "payout after": millions(flows.payout),
    })),
  );
}

function manage(policy: string): void {
  if (values.race !== undefined || values.stats !== undefined) {
    fail("--manage does not go together with --race or --stats.");
  }
  const names = POLICY_NAMES.filter((n) => policy === "all" || policy === n);
  if (names.length === 0) {
    fail(`--manage must be ${POLICY_NAMES.join(", ")} or all.`);
  }
  const games = wholeNumber("games", values.games ?? "10", 1000, 1);
  const seasons = wholeNumber("seasons", values.seasons ?? "3", 50, 1);
  try {
    printManaged(names, games, seasons);
  } catch (error) {
    fail((error as Error).message);
  }
}

if (values.manage !== undefined) {
  manage(values.manage);
} else if (values.seasons !== undefined || values.games !== undefined) {
  fail("--seasons and --games only work with --manage.");
} else if (values.stats !== undefined) {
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
