import { RATING_NAMES } from "@/game/driver-form";
import type { Driver, RatingChange } from "@/sim/types";
import styles from "./game.module.css";

export const signed = (points: number) =>
  points > 0 ? `+${points}` : `−${Math.abs(points)}`;

/** The driver ratings that changed after a race, and why. */
export function RatingChanges({
  changes,
  drivers,
}: {
  changes: RatingChange[];
  drivers: Driver[];
}) {
  const names = new Map(drivers.map((d) => [d.id, d.name]));
  return (
    <ul className={styles.ratingChanges}>
      {changes.map(({ driverId, rating, by, reason }, i) => (
        <li key={i}>
          <strong>
            {names.get(driverId)}: {signed(by)} {RATING_NAMES[rating]}
          </strong>
          <span>{reason[0].toUpperCase() + reason.slice(1)}</span>
        </li>
      ))}
    </ul>
  );
}
