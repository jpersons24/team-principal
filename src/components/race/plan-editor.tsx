import {
  addStop,
  canStartOn,
  MOST_STINTS,
  moveStop,
  removeStint,
  setTires,
  type PlanReview,
} from "@/game/plan-editor";
import type { WeatherOutlook } from "@/game/weather-outlook";
import { ALL_COMPOUNDS } from "@/sim/tires";
import type { Stint } from "@/sim/types";
import styles from "./race.module.css";
import { Tire, TIRE_LABELS } from "./tire";

function comparison(slower: number): string {
  if (slower === 0) return "Should be about as quick as the fastest strategy.";
  const seconds = Math.abs(slower);
  const unit = seconds === 1 ? "second" : "seconds";
  return `Should be about ${seconds} ${unit} ${slower > 0 ? "slower" : "quicker"} than the fastest strategy.`;
}

/** Changes a driver's plan stint by stint: tires, stops and their number. */
export function PlanEditor({
  driver,
  title,
  stints,
  laps,
  outlook,
  review,
  onChange,
  isFastest,
  onReset,
}: {
  driver: string;
  title: string;
  stints: Stint[];
  laps: number;
  outlook: WeatherOutlook;
  review: PlanReview;
  /** It is the fastest strategy, just as it came. */
  isFastest: boolean;
  onChange: (stints: Stint[]) => void;
  /** Back to the plan as it came. Left out if nothing has changed. */
  onReset?: () => void;
}) {
  return (
    <section className={styles.editor} aria-label={`Plan for ${driver}`}>
      <header>
        <h3>{title}</h3>
        {onReset && (
          <button type="button" className={styles.quiet} onClick={onReset}>
            Undo my changes
          </button>
        )}
      </header>
      <ol>
        {stints.map(({ compound, endLap }, i) => {
          const from = (stints[i - 1]?.endLap ?? 0) + 1;
          const { used, warning } = review.stints[i];
          const last = i === stints.length - 1;
          const move = (lap: number) => onChange(moveStop(stints, i, lap));
          return (
            <li key={i}>
              <div className={styles.stintHead}>
                <p>
                  <strong>
                    Laps {from} to {endLap}
                  </strong>{" "}
                  <span className={styles.muted}>
                    {TIRE_LABELS[compound]}, {used}% worn at the end
                  </span>
                </p>
                {stints.length > 1 && (
                  <button
                    type="button"
                    className={styles.quiet}
                    aria-label={`Remove laps ${from} to ${endLap}`}
                    onClick={() => onChange(removeStint(stints, i))}
                  >
                    Remove
                  </button>
                )}
              </div>
              <div
                className={styles.pitButtons}
                role="group"
                aria-label={`Tires for laps ${from} to ${endLap}`}
              >
                {ALL_COMPOUNDS.map((tires) => (
                  <button
                    key={tires}
                    type="button"
                    title={TIRE_LABELS[tires]}
                    aria-pressed={tires === compound}
                    disabled={i === 0 && !canStartOn(outlook, tires)}
                    onClick={() => onChange(setTires(stints, i, tires))}
                  >
                    <Tire compound={tires} />
                  </button>
                ))}
              </div>
              {last ? (
                <p className={styles.muted}>To the finish</p>
              ) : (
                <div className={styles.stopLap}>
                  <button
                    type="button"
                    aria-label="Stop a lap earlier"
                    onClick={() => move(endLap - 1)}
                  >
                    −
                  </button>
                  <label>
                    <span>Stop after lap {endLap}</span>
                    <input
                      type="range"
                      min={1}
                      max={laps - 1}
                      value={endLap}
                      onChange={(event) => move(Number(event.target.value))}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label="Stop a lap later"
                    onClick={() => move(endLap + 1)}
                  >
                    +
                  </button>
                </div>
              )}
              {warning && <p className={styles.warning}>{warning}</p>}
            </li>
          );
        })}
      </ol>
      <footer>
        <button
          type="button"
          className={styles.order}
          disabled={stints.length >= MOST_STINTS}
          onClick={() => onChange(addStop(stints))}
        >
          Add a stop
        </button>
        <p
          role="status"
          className={review.problem ? styles.warning : undefined}
        >
          {review.problem ??
            (isFastest ? "This is the fastest strategy on paper." : null) ??
            (review.slower !== null && comparison(review.slower))}
        </p>
      </footer>
    </section>
  );
}
