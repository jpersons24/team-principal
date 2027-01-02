import { CALENDAR_2026 } from "../data/tracks.ts";
import {
  PROGRAMS,
  SECOND_POINT,
  TRAINING_COST,
  TRAINING_RACES,
} from "../data/training.ts";
import { rngFor } from "../sim/rng.ts";
import { yearSeed } from "../sim/season.ts";
import type { RatingChange, SaveGame, TrainedRating } from "../sim/types.ts";
import { prices } from "./prices.ts";
import { canChange, newForm } from "./driver-form.ts";

export const TRAINED_RATINGS = Object.keys(PROGRAMS) as TrainedRating[];

/** What a program costs now. It gets dearer each time a driver repeats it. */
export function trainingCost(
  { trained }: Pick<SaveGame, "trained">,
  driverId: string,
  rating: TrainedRating,
) {
  const times = trained[driverId]?.[rating] ?? 0;
  return {
    research: TRAINING_COST.research + times * TRAINING_COST.researchMore,
    money:
      (TRAINING_COST.money + times * TRAINING_COST.moneyMore) * prices.training,
  };
}

export type TrainingBlock =
  | "training"
  | "season-over"
  | "potential"
  | "research-and-money"
  | "research"
  | "money";

/** Why a driver cannot start a program now, or null if they can. */
export function trainingBlock(
  save: SaveGame,
  driverId: string,
  rating: TrainedRating,
): TrainingBlock | null {
  if (save.training.some((t) => t.driverId === driverId)) return "training";
  // It would not be done in time.
  if (save.racesCompleted + TRAINING_RACES > CALENDAR_2026.length) {
    return "season-over";
  }
  const driver = save.drivers.find((d) => d.id === driverId)!;
  const form = save.driverForm[driverId] ?? newForm();
  if (!canChange(driver, form, rating, 1)) return "potential";
  const cost = trainingCost(save, driverId, rating);
  const lacksResearch = save.research < cost.research;
  const lacksMoney = save.balance < cost.money;
  if (lacksResearch && lacksMoney) return "research-and-money";
  if (lacksResearch) return "research";
  return lacksMoney ? "money" : null;
}

/** Pays for a program and starts it. Does nothing if it is blocked. */
export function startTraining(
  save: SaveGame,
  driverId: string,
  rating: TrainedRating,
): SaveGame {
  const { driverIds } = save.teams.find((t) => t.id === save.playerTeamId)!;
  if (!driverIds.includes(driverId)) return save;
  if (trainingBlock(save, driverId, rating)) return save;
  const cost = trainingCost(save, driverId, rating);
  const before = save.trained[driverId] ?? {};
  return {
    ...save,
    version: save.version + 1,
    research: save.research - cost.research,
    balance: save.balance - cost.money,
    training: [
      ...save.training,
      { driverId, rating, racesLeft: TRAINING_RACES },
    ],
    trained: {
      ...save.trained,
      [driverId]: { ...before, [rating]: (before[rating] ?? 0) + 1 },
    },
  };
}

/** One race of training. Finished programs raise the ratings. */
export function trainOn(
  save: Pick<
    SaveGame,
    | "drivers"
    | "driverForm"
    | "training"
    | "facilities"
    | "seed"
    | "season"
    | "racesCompleted"
  >,
): Pick<SaveGame, "drivers" | "driverForm" | "training"> & {
  ratingChanges: RatingChange[];
} {
  const training = save.training.map((t) => ({
    ...t,
    racesLeft: t.racesLeft - 1,
  }));
  let { drivers, driverForm } = save;
  const ratingChanges: RatingChange[] = [];
  for (const { driverId, rating, racesLeft } of training) {
    if (racesLeft > 0) continue;
    const index = drivers.findIndex((d) => d.id === driverId);
    const roll = rngFor(
      yearSeed(save.seed, save.season),
      210,
      save.racesCompleted,
      index,
    )();
    const form = driverForm[driverId] ?? newForm();
    let driver = drivers[index];
    let by = 0;
    const improve = () => {
      const ratings = {
        ...driver.ratings,
        [rating]: driver.ratings[rating] + 1,
      };
      driver = { ...driver, ratings };
      by++;
    };
    // The point that was paid for always comes, whatever races did meanwhile.
    if (driver.ratings[rating] < 99) improve();
    if (
      roll < SECOND_POINT[save.facilities.simulator] &&
      canChange(driver, form, rating, 1)
    ) {
      improve();
    }
    if (by === 0) continue;
    drivers = drivers.with(index, driver);
    const change = { ...form.change, [rating]: form.change[rating] + by };
    driverForm = { ...driverForm, [driverId]: { ...form, change } };
    ratingChanges.push({ driverId, rating, by, reason: "finished training" });
  }
  return {
    drivers,
    driverForm,
    training: training.filter((t) => t.racesLeft > 0),
    ratingChanges,
  };
}

/** Brings a save from before training up to date. */
export const addTraining = (save: SaveGame): SaveGame =>
  save.training && save.trained ? save : { ...save, training: [], trained: {} };
