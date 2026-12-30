import { TIRE_NAMES } from "@/game/race-messages";
import type { DriverCard } from "@/game/race-view";
import { ALL_COMPOUNDS } from "@/sim/tires";
import type { Compound, PlanStyle } from "@/sim/types";
import styles from "./race.module.css";
import type { RaceStore } from "./race-store";
import { Switch } from "./switch";
import { Tire, TIRE_LABELS } from "./tire";

const STYLES: [PlanStyle, string][] = [
  ["safe", "Safe"],
  ["balanced", "Balanced"],
  ["aggressive", "Aggressive"],
];

const countStops = (stops: number) =>
  stops === 0 ? "No stops" : stops === 1 ? "1 stop" : `${stops} stops`;

/** The rest of a driver's race: a style to start from, and every stop. */
export function DriverStrategy({
  driver,
  store,
}: {
  driver: DriverCard;
  store: RaceStore;
}) {
  const { driverId: id, stints, styleStops } = driver;
  return (
    <div className={styles.strategy} id={`strategy-${id}`}>
      <Switch
        label="Plan"
        options={STYLES.map(([style, name]) => [
          style,
          <>
            {name}
            {styleStops && (
              <span className={styles.styleStops}>
                {countStops(styleStops[style])}
              </span>
            )}
          </>,
        ])}
        value={driver.plan}
        onChange={(style) => store.switchPlan(id, style)}
      />
      {driver.fastest && (
        <p className={styles.fastestLine}>
          <strong>Fastest from here</strong> {driver.fastest.text}{" "}
          <span className={styles.muted}>
            {driver.fastest.slower < 2
              ? "Your plan should be about as quick."
              : `Your plan should be about ${driver.fastest.slower} seconds slower.`}
          </span>
        </p>
      )}
      <ol>
        {stints.map((stint, i) => {
          const { compound, endLap, canMove, earliest, latest, used } = stint;
          const last = i === stints.length - 1;
          const move = (lap: number) => store.moveStop(id, i, lap);
          return (
            <li key={i}>
              {i === 0 ? (
                <span className={styles.stintTire}>
                  <Tire compound={compound} /> On the car
                </span>
              ) : (
                <label className={styles.stintTire}>
                  <span className={styles.hidden}>
                    Tires after lap {stints[i - 1].endLap}
                  </span>
                  <Tire compound={compound} />
                  <select
                    value={compound}
                    onChange={(event) =>
                      store.setTires(id, i, event.target.value as Compound)
                    }
                  >
                    {ALL_COMPOUNDS.map((tires) => (
                      <option key={tires} value={tires}>
                        {TIRE_LABELS[tires]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <span className={used > 100 ? styles.warning : styles.muted}>
                {used > 100 ? "Won’t last" : `${used}% worn`}
              </span>
              {last ? (
                <span className={styles.stopRow}>To the finish</span>
              ) : (
                <div className={styles.stopRow}>
                  <button
                    type="button"
                    className={styles.nudge}
                    aria-label={`Stop for ${TIRE_NAMES[stints[i + 1].compound]} a lap earlier`}
                    disabled={!canMove || endLap <= earliest}
                    onClick={() => move(endLap - 1)}
                  >
                    −
                  </button>
                  <label>
                    <span>
                      Stop lap <strong>{endLap}</strong>
                    </span>
                    <input
                      type="range"
                      min={Math.min(earliest, endLap)}
                      max={Math.max(latest, endLap)}
                      value={endLap}
                      disabled={!canMove}
                      onChange={(event) => move(Number(event.target.value))}
                    />
                  </label>
                  <button
                    type="button"
                    className={styles.nudge}
                    aria-label={`Stop for ${TIRE_NAMES[stints[i + 1].compound]} a lap later`}
                    disabled={!canMove || endLap >= latest}
                    onClick={() => move(endLap + 1)}
                  >
                    +
                  </button>
                  <button
                    type="button"
                    className={styles.quiet}
                    aria-label={`Remove the stop on lap ${endLap}`}
                    disabled={!canMove}
                    onClick={() => store.removeStop(id, i)}
                  >
                    Remove
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {driver.planProblem && (
        <p className={styles.warning} role="status">
          {driver.planProblem}
        </p>
      )}
      <button
        type="button"
        className={styles.order}
        disabled={!driver.canAddStop}
        onClick={() => store.addStop(id)}
      >
        Add a stop
      </button>
    </div>
  );
}
