import type { RaceReport } from "../sim/race-types.ts";
import {
  gameStats,
  type GameResult,
  type SeasonStats,
} from "../game/autoplay.ts";
import { MILLION } from "../data/economy.ts";
import { standings } from "../sim/season.ts";
import { PLAYER_ID, type Batch } from "./settings.ts";

/** What is measured in every sample. */
export interface Metric {
  id: MetricId;
  label: string;
  group: "money" | "team" | "race";
  percent?: true;
  /** Either 0 or 1 in every sample. */
  yesNo?: true;
}

export const METRICS = [
  {
    id: "ended",
    label: "Teams that ran out of money",
    group: "money",
    percent: true,
    yesNo: true,
  },
  { id: "played", label: "Seasons played", group: "money" },
  { id: "money", label: "Money at the end ($M)", group: "money" },
  { id: "lowest", label: "Lowest after a season ($M)", group: "money" },
  {
    id: "debt",
    label: "Teams that ran out of money in a season",
    group: "money",
    percent: true,
    yesNo: true,
  },
  { id: "reputation", label: "Reputation at the end", group: "money" },
  { id: "bestPlace", label: "Your best championship place", group: "team" },
  { id: "playerFinish", label: "Your average finish", group: "team" },
  { id: "playerPoints", label: "Your points per race", group: "team" },
  {
    id: "playerScores",
    label: "Races with your car in the points",
    group: "team",
    percent: true,
  },
  {
    id: "playerPlace",
    label: "Your place in the championship",
    group: "team",
  },
  { id: "passes", label: "Passes on track per race", group: "race" },
  { id: "stops", label: "Pit stops per finisher", group: "race" },
  { id: "retirements", label: "Retirements per race", group: "race" },
  {
    id: "safetyCar",
    label: "Races with a safety car",
    group: "race",
    percent: true,
  },
  { id: "rain", label: "Races with rain", group: "race", percent: true },
  { id: "winningGap", label: "Winner’s lead (s)", group: "race" },
  { id: "poleWins", label: "Won from pole", group: "race", percent: true },
  {
    id: "winners",
    label: "Different winners in a season",
    group: "race",
  },
  {
    id: "titleGap",
    label: "Champion’s lead in points",
    group: "race",
  },
] as const satisfies (Omit<Metric, "id"> & { id: string })[];

export type MetricId = (typeof METRICS)[number]["id"];

/** What is kept of a race while its season goes on. The rest is large. */
export interface Digest extends Pick<RaceReport, "results"> {
  passes: number;
  safetyCar: boolean;
  rain: boolean;
}

export const digest = (report: RaceReport): Digest => ({
  results: report.results,
  passes: report.duels.filter((d) => d.passed).length,
  safetyCar: report.safetyCars.length > 0,
  rain: report.conditions.some((c) => c.rain > 0),
});

/** How one team or driver did. Counts, so that they can be added up. */
export interface Tally {
  starts: number;
  /** Sum of all finishing places. Retired cars count where they are listed. */
  places: number;
  grid: number;
  points: number;
  wins: number;
  podiums: number;
  retirements: number;
  /** How often each place was reached, first place first. */
  finishes: number[];
  titles: number;
  /** Sum of places in the championship, for seasons. */
  standing: number;
}

export interface Sample {
  metrics: Partial<Record<MetricId, number>>;
  teams: Record<string, Tally>;
  drivers: Record<string, Tally>;
  /** Championships that were run to the end. */
  seasons: number;
  game?: GameResult;
}

/** A number measured over all samples. */
export interface Measure {
  mean: number;
  /** Standard deviation between samples. */
  spread: number;
  samples: number;
}

export interface Summary {
  races: number;
  samples: number;
  seasons: number;
  metrics: Partial<Record<MetricId, Measure>>;
  teams: Record<string, Tally>;
  drivers: Record<string, Tally>;
  /** For full games: how the teams were doing, season by season. */
  bySeason?: SeasonStats[];
}

const average = (values: number[]) =>
  values.reduce((sum, v) => sum + v, 0) / values.length;

const newTally = (): Tally => ({
  starts: 0,
  places: 0,
  grid: 0,
  points: 0,
  wins: 0,
  podiums: 0,
  retirements: 0,
  finishes: [],
  titles: 0,
  standing: 0,
});

function tally(
  races: Digest[],
  key: "teamId" | "driverId",
  isSeason: boolean,
): Record<string, Tally> {
  const all: Record<string, Tally> = {};
  for (const row of races.flatMap((race) => race.results)) {
    const t = (all[row[key]] ??= newTally());
    t.starts++;
    t.places += row.position;
    t.grid += row.grid;
    t.points += row.points;
    if (row.retired) {
      t.retirements++;
    } else {
      if (row.position === 1) t.wins++;
      if (row.position <= 3) t.podiums++;
    }
    const i = row.position - 1;
    while (t.finishes.length <= i) t.finishes.push(0);
    t.finishes[i]++;
  }
  if (isSeason) {
    standings(races, key).forEach(({ id }, i) => {
      all[id].standing += i + 1;
      if (i === 0) all[id].titles++;
    });
  }
  return all;
}

/** Boils one or more seasons, or a single race, down to what the lab shows. */
export function summarize(
  seasons: Digest[][],
  { mode }: Pick<Batch, "mode">,
  game?: GameResult,
): Sample {
  const races = seasons.flat();
  const isSeason = mode !== "races";
  const perRace = (count: (race: Digest) => number) =>
    average(races.map(count));
  const share = (test: (race: Digest) => boolean) =>
    perRace((race) => (test(race) ? 1 : 0));
  const own = (race: Digest) =>
    race.results.filter((r) => r.teamId === PLAYER_ID);
  const teams = seasons.map((s) => tally(s, "teamId", isSeason));
  const drivers = seasons.map((s) => tally(s, "driverId", isSeason));

  const metrics: Sample["metrics"] = {
    playerFinish: perRace((r) => average(own(r).map((x) => x.position))),
    playerPoints: perRace((r) => own(r).reduce((sum, x) => sum + x.points, 0)),
    playerScores: share((r) => own(r).some((x) => x.points > 0)),
    passes: perRace((r) => r.passes),
    retirements: perRace((r) => r.results.filter((x) => x.retired).length),
    safetyCar: share((r) => r.safetyCar),
    rain: share((r) => r.rain),
    poleWins: share((r) => r.results[0].grid === 1 && !r.results[0].retired),
  };
  // With extreme settings a race can end with one car left, or none at all.
  const finishers = races.map((r) => r.results.filter((x) => !x.retired));
  const some = finishers.filter((list) => list.length > 0);
  if (some.length > 0) {
    metrics.stops = average(
      some.map((list) => average(list.map((x) => x.stops))),
    );
  }
  const close = finishers.filter((list) => list.length > 1);
  if (close.length > 0) {
    metrics.winningGap = average(close.map((list) => list[1].gap));
  }
  if (isSeason) {
    metrics.playerPlace = average(teams.map((t) => t[PLAYER_ID].standing));
    metrics.winners = average(
      drivers.map((all) => Object.values(all).filter((d) => d.wins > 0).length),
    );
    metrics.titleGap = average(
      seasons.map((s) => {
        const [first, second] = standings(s, "driverId");
        return first.points - second.points;
      }),
    );
  }
  if (game) {
    const last = game.seasons.at(-1)!;
    const balances = game.seasons.map((s) => s.balance / MILLION);
    metrics.ended = game.ended ? 1 : 0;
    metrics.played = game.seasons.length;
    metrics.money = last.balance / MILLION;
    metrics.lowest = Math.min(...balances);
    metrics.debt = game.seasons.some((s) => s.balance < 0 || s.rescued) ? 1 : 0;
    metrics.reputation = last.reputation;
    metrics.bestPlace = Math.min(...game.seasons.map((s) => s.place));
  }
  return {
    metrics,
    teams: addUp(teams),
    drivers: addUp(drivers),
    seasons: isSeason ? seasons.length : 0,
    ...(game && { game }),
  };
}

function measure(values: number[]): Measure {
  const mean = average(values);
  const spread =
    values.length < 2
      ? 0
      : Math.sqrt(
          values.reduce((sum, v) => sum + (v - mean) ** 2, 0) /
            (values.length - 1),
        );
  return { mean, spread, samples: values.length };
}

function addUp(all: Record<string, Tally>[]): Record<string, Tally> {
  const result: Record<string, Tally> = {};
  for (const tallies of all) {
    for (const [id, from] of Object.entries(tallies)) {
      const to = (result[id] ??= newTally());
      for (const key of Object.keys(from) as (keyof Tally)[]) {
        if (key !== "finishes") to[key] += from[key];
      }
      from.finishes.forEach((n, i) => {
        to.finishes[i] = (to.finishes[i] ?? 0) + n;
      });
    }
  }
  return result;
}

/** Adds up all samples of a run, in order. */
export function combine(samples: Sample[]): Summary {
  const drivers = addUp(samples.map((s) => s.drivers));
  const metrics: Summary["metrics"] = {};
  for (const { id } of METRICS) {
    const values = samples.flatMap((s) => s.metrics[id] ?? []);
    if (values.length > 0) metrics[id] = measure(values);
  }
  const games = samples.flatMap((s) => s.game ?? []);
  return {
    // Somebody is listed first in every race.
    races: Object.values(drivers).reduce((n, d) => n + (d.finishes[0] ?? 0), 0),
    samples: samples.length,
    seasons: samples.reduce((sum, s) => sum + s.seasons, 0),
    metrics,
    teams: addUp(samples.map((s) => s.teams)),
    drivers,
    ...(games.length > 0 && { bySeason: gameStats(games) }),
  };
}

/** The metrics of each sample, for an exact comparison of two runs. */
export const metricsOf = (samples: Sample[]): Sample["metrics"][] =>
  samples.map((s) => s.metrics);

export interface Difference {
  by: number;
  /** Half the width of the 95% interval around it, or null if unknown. */
  margin: number | null;
  /** Too large to be luck. */
  clear: boolean;
}

/** From here on the bell curve is close enough for a 95% interval. */
const FEWEST_SAMPLES = 10;

function difference(by: number, error: number, samples: number): Difference {
  if (samples < FEWEST_SAMPLES) return { by, margin: null, clear: false };
  const margin = 1.96 * error;
  return { by, margin, clear: Math.abs(by) > margin };
}

/**
 * Where the average would most likely be after endless samples, 19 times out of
 * 20. Null if there are too few to say.
 */
export function rangeOf(
  { mean, spread, samples }: Measure,
  yesNo: boolean,
): [number, number] | null {
  if (samples < FEWEST_SAMPLES) return null;
  if (!yesNo) {
    const margin = (1.96 * spread) / Math.sqrt(samples);
    return [mean - margin, mean + margin];
  }
  // Wilson's interval: none out of 25 does not mean that it never happens.
  const z2 = 1.96 ** 2;
  const center = (mean + z2 / (2 * samples)) / (1 + z2 / samples);
  const margin =
    (1.96 / (1 + z2 / samples)) *
    Math.sqrt((mean * (1 - mean)) / samples + z2 / (4 * samples ** 2));
  return [Math.max(0, center - margin), Math.min(1, center + margin)];
}

/** How far one run is from another, going by their averages alone. */
export function compareMeasures(a: Measure, b: Measure): Difference {
  return difference(
    a.mean - b.mean,
    Math.sqrt(a.spread ** 2 / a.samples + b.spread ** 2 / b.samples),
    Math.min(a.samples, b.samples),
  );
}

/**
 * The same for two runs of the same races. Most of the luck is shared then, so
 * smaller differences show.
 */
export function comparePairs(
  a: Sample["metrics"][],
  b: Sample["metrics"][],
  id: MetricId,
): Difference {
  const pairs = a.flatMap((sample, i) => {
    const [x, y] = [sample[id], b[i]?.[id]];
    return x === undefined || y === undefined ? [] : [x - y];
  });
  if (pairs.length === 0) return { by: 0, margin: null, clear: false };
  const { mean, spread, samples } = measure(pairs);
  return difference(mean, spread / Math.sqrt(samples), samples);
}
