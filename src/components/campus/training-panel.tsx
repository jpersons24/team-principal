import { PROGRAMS, SECOND_POINT, TRAINING_RACES } from "@/data/training";
import { RATING_NAMES } from "@/game/driver-form";
import { formatMoney } from "@/game/money";
import {
  TRAINED_RATINGS,
  trainingBlock,
  trainingCost,
  type TrainingBlock,
} from "@/game/training";
import type { Driver, SaveGame, TrainedRating } from "@/sim/types";
import { Helmet } from "../ui/art";
import styles from "../game.module.css";
import { races } from "./facility-panel";

const titled = (text: string) => text[0].toUpperCase() + text.slice(1);

function reason(
  block: TrainingBlock,
  save: SaveGame,
  cost: { research: number; money: number },
): string | null {
  const points = `${cost.research - save.research} more research points`;
  const money = formatMoney(cost.money - save.balance);
  switch (block) {
    case "potential":
      return "At the limit of their potential.";
    case "research":
      return `You need ${points}.`;
    case "money":
      return `You are ${money} short.`;
    case "research-and-money":
      return `You need ${points} and ${money} more.`;
    case "training":
    case "season-over":
      return null;
  }
}

/** The programs one driver can do, or the one they are on. */
function DriverTraining({
  driver,
  save,
  onTrain,
}: {
  driver: Driver;
  save: SaveGame;
  onTrain: (driverId: string, rating: TrainedRating) => void;
}) {
  const now = save.training.find((t) => t.driverId === driver.id);
  const tooLate =
    !now && trainingBlock(save, driver.id, "pace") === "season-over";
  return (
    <section
      className={styles.facility}
      aria-label={`${driver.name}, training`}
    >
      <header>
        <span className={styles.headArt}>
          <Helmet id={driver.id} />
        </span>
        <h3>{driver.name}</h3>
        <span>{now ? "In training" : "Free to train"}</span>
      </header>
      {tooLate && (
        <p className={styles.levelText}>
          Too few races are left this season to finish a program.
        </p>
      )}
      <ol>
        {TRAINED_RATINGS.map((rating) => {
          const active = now?.rating === rating;
          const name = titled(RATING_NAMES[rating]);
          const cost = trainingCost(save, driver.id, rating);
          const block = trainingBlock(save, driver.id, rating);
          const why = block && reason(block, save, cost);
          return (
            <li
              key={rating}
              data-state={active ? "building" : now ? "later" : undefined}
            >
              <div className={styles.levelHead}>
                <strong>
                  {name} {driver.ratings[rating]}
                </strong>
                <span>
                  {active
                    ? `Ready in ${races(now.racesLeft)}`
                    : `${cost.research} research, ${formatMoney(cost.money)}`}
                </span>
              </div>
              <div className={styles.program}>
                <p>
                  {PROGRAMS[rating]}
                  {why && <strong> {why}</strong>}
                </p>
                {!now && !tooLate && (
                  <button
                    type="button"
                    aria-label={`Train ${RATING_NAMES[rating]}, ${driver.name}`}
                    disabled={block !== null}
                    onClick={() => onTrain(driver.id, rating)}
                  >
                    Train
                  </button>
                )}
              </div>
              {active && (
                <span className={styles.progress} aria-hidden>
                  {Array.from({ length: TRAINING_RACES }, (_, n) => (
                    <span
                      key={n}
                      data-on={n < TRAINING_RACES - now.racesLeft || undefined}
                    />
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function TrainingPanel({
  drivers,
  save,
  onTrain,
}: {
  drivers: Driver[];
  save: SaveGame;
  onTrain: (driverId: string, rating: TrainedRating) => void;
}) {
  const chance = Math.round(SECOND_POINT[save.facilities.simulator] * 100);
  return (
    <>
      <p className={styles.help}>
        A program takes {races(TRAINING_RACES)} and adds 1 point, with a{" "}
        {chance}% chance of 2. A better simulator raises that chance. Repeating
        a program costs more each time.
      </p>
      {drivers.map((driver) => (
        <DriverTraining
          key={driver.id}
          driver={driver}
          save={save}
          onTrain={onTrain}
        />
      ))}
    </>
  );
}
