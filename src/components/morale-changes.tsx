import type { Driver, MoraleChange, SaveGame } from "@/sim/types";
import { MoodFace } from "./ui/pieces";
import styles from "./game.module.css";
import { signed } from "./rating-changes";

const GROUPS: Record<Exclude<MoraleChange["group"], "driver">, string> = {
  raceTeam: "Race team",
  pitCrew: "Pit crew",
  development: "Workshop",
  office: "Office",
};

/** Why a score moved, each reason with what it did. */
export function MoraleReasons({ change }: { change: MoraleChange }) {
  return (
    <ul className={styles.moraleReasons}>
      {change.reasons.map(({ by, reason }) => (
        <li key={reason}>
          <span>{reason}</span> <span data-down={by < 0}>{signed(by)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Everyone whose mood moved after the last race, and why. */
export function MoraleChanges({
  changes,
  morale,
  drivers,
}: {
  changes: MoraleChange[];
  morale: SaveGame["morale"];
  drivers: Driver[];
}) {
  return (
    <div className={styles.moraleChanges}>
      {changes.map((change) => {
        const { group, driverId, by } = change;
        const isDriver = group === "driver";
        const score = isDriver ? morale.drivers[driverId!] : morale[group];
        const name = isDriver
          ? drivers.find((d) => d.id === driverId)?.name
          : GROUPS[group];
        return (
          <section key={driverId ?? group}>
            <h3>{name}</h3>
            <p>
              <MoodFace score={score} /> {score}{" "}
              <span>
                {by === 0 ? "no change" : `${signed(by)} in this race`}
              </span>
            </p>
            <MoraleReasons change={change} />
          </section>
        );
      })}
    </div>
  );
}
