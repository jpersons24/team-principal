import { TIRE_NAMES } from "@/game/race-messages";
import type { DriverCard, PlanRow } from "@/game/race-view";
import { ALL_COMPOUNDS } from "@/sim/tires";
import type { Compound } from "@/sim/types";
import styles from "./race.module.css";
import type { RaceStore } from "./race-store";
import { TIRE_LABELS } from "./tire";

/** The rest of a driver's race, stop by stop. */
export function DriverStrategy({
  driver,
  store,
}: {
  driver: DriverCard;
  store: RaceStore;
}) {
  const { driverId: id, stints, fastest } = driver;
  return (
    <div className={styles.strategy} role="group" aria-label="Strategy">
      <ol>
        {stints.map((stint, i) => (
          <StintRow key={i} driver={driver} i={i} stint={stint} store={store} />
        ))}
      </ol>
      {driver.planProblem && (
        <p className={styles.warning} role="status">
          {driver.planProblem}
        </p>
      )}
      <div className={styles.planFoot}>
        <button
          type="button"
          className={styles.order}
          disabled={!driver.canAddStop}
          onClick={() => store.addStop(id)}
        >
          Add a stop
        </button>
        {fastest && (
          <p>
            <strong>{fastest.unsure ? "Best guess:" : "Fastest:"}</strong>{" "}
            {fastest.text}{" "}
            <span className={styles.muted}>
              {fastest.slower < (fastest.unsure ? 5 : 2)
                ? "Your plan is about as quick."
                : fastest.unsure
                  ? "Your plan could be slower."
                  : `Your plan is about ${fastest.slower} s slower.`}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

/** One set of tires, and the stop that ends it, on a single line. */
function StintRow({
  driver: { driverId: id, stints },
  i,
  stint,
  store,
}: {
  driver: DriverCard;
  i: number;
  stint: PlanRow;
  store: RaceStore;
}) {
  const { compound, endLap, canMove, earliest, latest, used } = stint;
  const next = stints[i + 1];
  const move = (lap: number) => store.moveStop(id, i, lap);
  return (
    <li>
      {i === 0 ? (
        <span className={styles.stintTire} data-tire={compound}>
          {TIRE_LABELS[compound]}
          <span className={styles.hidden}> on the car</span>
        </span>
      ) : (
        <select
          className={styles.stintTire}
          data-tire={compound}
          aria-label={`Tires after lap ${stints[i - 1].endLap}`}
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
      )}
      <span
        className={used > 100 ? styles.warning : styles.muted}
        title="How worn the tires should be at the end"
      >
        {used > 100 ? "Won’t last" : `${used}% worn`}
      </span>
      {next ? (
        <>
          <button
            type="button"
            className={styles.nudge}
            aria-label={`Stop for ${TIRE_NAMES[next.compound]} a lap earlier`}
            disabled={!canMove || endLap <= earliest}
            onClick={() => move(endLap - 1)}
          >
            −
          </button>
          <span className={styles.stopAt}>
            Lap <strong>{endLap}</strong>
          </span>
          <button
            type="button"
            className={styles.nudge}
            aria-label={`Stop for ${TIRE_NAMES[next.compound]} a lap later`}
            disabled={!canMove || endLap >= latest}
            onClick={() => move(endLap + 1)}
          >
            +
          </button>
          <input
            type="range"
            aria-label={`Lap of the stop for ${TIRE_NAMES[next.compound]}`}
            min={Math.min(earliest, endLap)}
            max={Math.max(latest, endLap)}
            value={endLap}
            disabled={!canMove}
            onChange={(event) => move(Number(event.target.value))}
          />
          <button
            type="button"
            className={styles.nudge}
            title="Remove this stop"
            aria-label={`Remove the stop on lap ${endLap}`}
            disabled={!canMove}
            onClick={() => store.removeStop(id, i)}
          >
            ×
          </button>
        </>
      ) : (
        <span className={styles.toFinish}>To the finish</span>
      )}
    </li>
  );
}
