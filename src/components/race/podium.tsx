import type { ResultRow } from "@/sim/types";
import { ordinal } from "../ordinal";
import { Helmet } from "../ui/art";
import styles from "./results.module.css";

/** The first three, on their steps. The result below says the same. */
export function Podium({
  results,
  names,
}: {
  results: ResultRow[];
  names: Map<string, string>;
}) {
  // From left to right, as on a real podium.
  const steps = [results[1], results[0], results[2]].filter(
    (row) => row && !row.retired,
  );
  return (
    <div className={styles.podium} aria-hidden>
      {steps.map(({ driverId, position }) => (
        <div key={driverId} data-place={position}>
          <Helmet id={driverId} />
          <span>{names.get(driverId)}</span>
          <strong>{position}</strong>
        </div>
      ))}
    </div>
  );
}

/** How each of the player's drivers did, as one card per driver. */
export function OwnResults({
  rows,
  names,
}: {
  rows: ResultRow[];
  names: Map<string, string>;
}) {
  return (
    <div className={styles.own} aria-hidden>
      {rows.map((row) => {
        const gained = row.grid - row.position;
        return (
          <div key={row.driverId} data-points={row.points > 0 || undefined}>
            <Helmet id={row.driverId} />
            <span>
              {names.get(row.driverId)}
              <small>
                {row.retired
                  ? "Did not finish"
                  : gained > 0
                    ? `Up ${gained} from the grid`
                    : gained < 0
                      ? `Down ${-gained} from the grid`
                      : "Where they started"}
              </small>
            </span>
            <strong>{row.retired ? "Out" : ordinal(row.position)}</strong>
          </div>
        );
      })}
    </div>
  );
}
