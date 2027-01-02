import {
  CLEAN_RACE,
  FAVORITE_GAP,
  LEARNING,
  MISTAKE,
  MOST_LOST,
  MOST_PER_RACE,
  PACE,
  RACECRAFT,
  TIRES,
  WET_WEIGHT,
} from "../data/driver-form.ts";
import { DRIVER_POOL, RACE_DRIVERS } from "../data/drivers.ts";
import { paceDeficit } from "../sim/race-pace.ts";
import { CONTACT, MISTAKES, WORN_TIRES } from "../sim/race.ts";
import type { RaceReport, RatingsRow } from "../sim/race-types.ts";
import { isDry, SLICKS_LIMIT } from "../sim/tires.ts";
import type {
  Driver,
  DriverForm,
  DriverRatings,
  LearnedRating,
  RatingChange,
  SaveGame,
  Track,
} from "../sim/types.ts";
import { learningSpeed } from "./morale.ts";

// Every race is evidence of how good a driver is, compared with what their
// ratings and car promise. Doing just as well as expected changes nothing.

export const LEARNED_RATINGS: LearnedRating[] = [
  "pace",
  "consistency",
  "tireManagement",
  "wetWeather",
  "racecraft",
];

export const RATING_NAMES: Record<LearnedRating, string> = {
  pace: "pace",
  consistency: "consistency",
  tireManagement: "tire management",
  wetWeather: "wet weather",
  racecraft: "racecraft",
};

const BEST = 99;
/** Close enough to the next point to tell the player about it. */
const CLOSE = 0.5;

const noPoints = (): Record<LearnedRating, number> => ({
  pace: 0,
  consistency: 0,
  tireManagement: 0,
  wetWeather: 0,
  racecraft: 0,
});

export const newForm = (): DriverForm => ({
  progress: noPoints(),
  change: noPoints(),
});

export const overall = (ratings: DriverRatings): number => {
  const all = Object.values(ratings);
  return all.reduce((sum, rating) => sum + rating, 0) / all.length;
};

const limit = (value: number, most: number) =>
  Math.max(-most, Math.min(most, value));

/** What a race says about one rating. Above 0 is better than expected. */
interface Evidence {
  amount: number;
  /** The biggest part of it, in words. */
  reason: string;
}

/** Adds parts up, and keeps the reason of the one that did the most. */
function weigh(parts: Evidence[]): Evidence {
  const amount = parts.reduce((sum, part) => sum + part.amount, 0);
  const [main] = parts
    .filter((part) => part.amount * amount > 0)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  return { amount, reason: main?.reason ?? "" };
}

/** The chance that one car finishes ahead of another, going by the ratings. */
function chanceAhead(
  own: RatingsRow,
  rival: RatingsRow,
  track: Track,
  wetness: number,
): number {
  const lost = ({ car, driver, raceEngineer }: RatingsRow) =>
    paceDeficit(
      {
        car,
        driver: { ratings: driver },
        raceEngineer,
        morale: 60,
      },
      track,
      wetness,
    );
  return 1 / (1 + Math.exp((lost(own) - lost(rival)) / FAVORITE_GAP));
}

/** What a race says about each of a driver's ratings. */
export function evidenceFrom(
  report: RaceReport,
  driverId: string,
  track: Track,
): Record<LearnedRating, Evidence> {
  const row = report.results.find((r) => r.driverId === driverId)!;
  const ratings = new Map(report.ratings.map((r) => [r.driverId, r]));
  const own = ratings.get(driverId)!;
  const laps = report.laps.filter((l) => l.driverId === driverId);
  const incidents = report.incidents.filter((i) => i.driverIds[0] === driverId);
  const average = (values: number[]) =>
    values.reduce((sum, v) => sum + v, 0) / Math.max(1, values.length);
  const wetnessOn = new Map(report.conditions.map((c) => [c.lap, c.wetness]));
  const isWet = (lap: number) => (wetnessOn.get(lap) ?? 0) > SLICKS_LIMIT;

  // The finish, among the cars that got there. Breakdowns count for nothing.
  const finishers = report.results.filter((r) => !r.retired);
  const wetness = average(report.conditions.map((c) => c.wetness));
  const ahead = (id: string) =>
    chanceAhead(own, ratings.get(id)!, track, wetness);
  let finish: Evidence = { amount: 0, reason: "" };
  if (!row.retired) {
    const rivals = finishers.filter((r) => r.driverId !== driverId);
    const expected =
      1 + rivals.reduce((sum, r) => sum + 1 - ahead(r.driverId), 0);
    const place = 1 + finishers.indexOf(row);
    const parts: Evidence[] = [
      {
        amount: (expected - place) * PACE.perPlace,
        reason:
          place < expected
            ? "finished higher than expected"
            : "finished lower than expected",
      },
    ];
    const mate = rivals.find((r) => r.teamId === row.teamId);
    if (mate) {
      const won = row.position < mate.position;
      parts.push({
        amount: (Number(won) - ahead(mate.driverId)) * PACE.teammate,
        reason: won ? "beat their teammate" : "lost to their teammate",
      });
    }
    finish = weigh(parts);
  }
  const wetShare = average(report.conditions.map((c) => Number(isWet(c.lap))));

  // Mistakes in the rain are easier to forgive.
  const mistakes = incidents.filter((i) => MISTAKES.includes(i.cause));
  const covered = Math.min(1, row.lapsCompleted / track.laps);
  const consistency = weigh([
    {
      amount: mistakes.length === 0 ? CLEAN_RACE * covered : 0,
      reason: "drove a clean race",
    },
    ...mistakes.map(({ kind, lap }) => ({
      amount: -MISTAKE[kind as keyof typeof MISTAKE] * (isWet(lap) ? 0.5 : 1),
      reason:
        kind === "crash"
          ? "crashed through their own mistake"
          : kind === "spin"
            ? "spun"
            : "damaged the car",
    })),
  ]);

  // Dry tires only, as rain decides how long the others last.
  const dryLaps = laps.filter((l) => isDry(l.compound));
  const stints = Map.groupBy(
    dryLaps,
    ({ lap }) =>
      report.pitStops.filter((s) => s.driverId === driverId && s.lap <= lap)
        .length,
  );
  const longStints = [...stints.values()].filter((stint) => {
    const wear = stint.at(-1)!.tireWear;
    return wear >= TIRES.longStint && wear <= 1;
  });
  const tires = weigh([
    {
      amount: longStints.length * TIRES.perLongStint,
      reason: "made the tires last",
    },
    {
      amount:
        -dryLaps.filter((l) => l.tireWear > 1).length * TIRES.perWornOutLap,
      reason: "wore the tires out",
    },
    {
      amount:
        -incidents.filter((i) => i.cause === WORN_TIRES).length *
        TIRES.puncture,
      reason: "had a puncture on worn tires",
    },
  ]);

  // Every pass made or stopped counts by how unlikely it was.
  let gained = 0;
  let spread = 0;
  for (const { attackerId, defenderId, passed, chance } of report.duels) {
    if (attackerId !== driverId && defenderId !== driverId) continue;
    const surprise = Number(passed) - chance;
    gained += attackerId === driverId ? surprise : -surprise;
    spread += chance * (1 - chance);
  }
  const duels = (gained / Math.sqrt(Math.max(1, spread))) * RACECRAFT.duels;
  const racecraft = weigh([
    {
      amount: duels,
      reason:
        duels > 0
          ? "came out ahead in close fights"
          : "lost out in close fights",
    },
    {
      amount:
        -incidents.filter((i) => i.cause.startsWith(CONTACT)).length *
        RACECRAFT.contact,
      reason: "hit another car",
    },
  ]);

  return {
    pace: { ...finish, amount: finish.amount * (1 - wetShare) },
    consistency,
    tireManagement: tires,
    wetWeather: {
      amount: finish.amount * wetShare * WET_WEIGHT,
      reason: finish.reason && `${finish.reason} in the wet`,
    },
    racecraft,
  };
}

/** Whether a rating may still go up or down by a point this season. */
export function canChange(
  { ratings, potential }: Driver,
  { change }: DriverForm,
  rating: LearnedRating,
  by: 1 | -1,
): boolean {
  if (by < 0) return change[rating] > -MOST_LOST;
  const next = { ...ratings, [rating]: ratings[rating] + 1 };
  return next[rating] <= BEST && overall(next) <= potential;
}

/** The ratings that are close to going up, and close to going down. */
export function outlook(driver: Driver, form: DriverForm) {
  const close = (by: 1 | -1) =>
    LEARNED_RATINGS.filter(
      (rating) =>
        form.progress[rating] * by >= CLOSE &&
        canChange(driver, form, rating, by),
    );
  return { improving: close(1), slipping: close(-1) };
}

/** Moves one driver's ratings by what a race says about them. */
export function learn(
  driver: Driver,
  form: DriverForm,
  evidence: Record<LearnedRating, Evidence>,
  season: number,
  /** How fast they learn from good races, 1 being normal. */
  speed = 1,
): { driver: Driver; form: DriverForm; changes: RatingChange[] } {
  const age = season - driver.birthYear;
  const { gains, losses } = LEARNING.find(({ upTo }) => age <= upTo)!;
  const ratings = { ...driver.ratings };
  const progress = { ...form.progress };
  const change = { ...form.change };
  const changes: RatingChange[] = [];
  for (const rating of LEARNED_RATINGS) {
    const { amount, reason } = evidence[rating];
    const moved = limit(
      amount * (amount > 0 ? gains * speed : losses),
      MOST_PER_RACE,
    );
    const now = limit(progress[rating] + moved, 1);
    progress[rating] = now;
    // An old result may have done most of it, but this race tipped it over.
    if (Math.abs(now) < 1 || moved === 0) continue;
    const by = now > 0 ? 1 : -1;
    const soFar = { ...driver, ratings };
    if (!canChange(soFar, { progress, change }, rating, by)) continue;
    ratings[rating] += by;
    change[rating] += by;
    progress[rating] = 0;
    changes.push({ driverId: driver.id, rating, by, reason });
  }
  return {
    driver: changes.length > 0 ? { ...driver, ratings } : driver,
    form: { progress, change },
    changes,
  };
}

/** What a race did to the player's drivers. */
export function learnFromRace(
  save: Pick<
    SaveGame,
    "drivers" | "driverForm" | "season" | "morale" | "facilities"
  >,
  report: RaceReport,
  driverIds: string[],
  track: Track,
): Pick<SaveGame, "drivers" | "driverForm"> & {
  ratingChanges: RatingChange[];
} {
  const driverForm = { ...save.driverForm };
  const ratingChanges: RatingChange[] = [];
  const drivers = save.drivers.map((driver) => {
    if (!driverIds.includes(driver.id)) return driver;
    const learned = learn(
      driver,
      driverForm[driver.id] ?? newForm(),
      evidenceFrom(report, driver.id, track),
      save.season,
      learningSpeed(save.morale, driver.id, save.facilities.simulator),
    );
    driverForm[driver.id] = learned.form;
    ratingChanges.push(...learned.changes);
    return learned.driver;
  });
  return { drivers, driverForm, ratingChanges };
}

/** Brings a save from before racecraft and changing ratings up to date. */
export function addDriverForm(save: SaveGame): SaveGame {
  if (save.driverForm) return save;
  const racecraft = new Map(
    [...RACE_DRIVERS, ...DRIVER_POOL].map((d) => [d.id, d.ratings.racecraft]),
  );
  const { driverIds } = save.teams.find((t) => t.id === save.playerTeamId)!;
  return {
    ...save,
    drivers: save.drivers.map((driver) => ({
      ...driver,
      ratings: { ...driver.ratings, racecraft: racecraft.get(driver.id) ?? 75 },
    })),
    driverForm: Object.fromEntries(driverIds.map((id) => [id, newForm()])),
    races: save.races.map((race) => ({ ...race, ratingChanges: [] })),
  };
}
