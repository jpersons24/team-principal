import type { Conditions } from "@/game/race-view";
import styles from "./race.module.css";

const TRENDS = {
  drying: "and drying",
  wetter: "and getting wetter",
  steady: "",
};

const BEST = {
  slicks: "Slicks",
  intermediate: "Intermediates",
  wet: "Wets",
};

/** The sky, how dry the track is, and when the best tires will change. */
export function ConditionsBar({ conditions }: { conditions: Conditions }) {
  const { sky, dryness, trend, best, change, newTiresLap } = conditions;
  return (
    <section className={styles.conditions} aria-label="Weather and track">
      <div>
        <p className={styles.sky}>{sky}</p>
        <p>
          Track <strong>{dryness}% dry</strong> {TRENDS[trend]}
        </p>
      </div>
      <div className={styles.dryness} aria-hidden>
        <div className={styles.zones}>
          {conditions.zones.map(({ tires, share }) => (
            <span
              key={tires}
              data-tires={tires}
              data-on={tires === best || undefined}
              style={{ flexGrow: share }}
            >
              {BEST[tires]}
            </span>
          ))}
          <span className={styles.now} style={{ left: `${dryness}%` }} />
        </div>
      </div>
      <p className={styles.outlook}>
        <strong>{BEST[best]} are quickest now.</strong>{" "}
        {change
          ? `${BEST[change.to]} should be quicker from about lap ${change.lap}.`
          : best !== "slicks" &&
            (sky === "No rain"
              ? "It will not dry enough to change that before the end."
              : "That stays so while this rain keeps up.")}
        {change &&
          newTiresLap !== null &&
          ` Pit now: new tires from lap ${newTiresLap}.`}
      </p>
    </section>
  );
}
