import type { Conditions, TireGap, TirePace } from "@/game/conditions";
import styles from "./race.module.css";

const TRENDS = {
  drying: "and drying",
  wetter: "and getting wetter",
  steady: "",
};

const TIRES = {
  slicks: "Slicks",
  intermediate: "Intermediates",
  wet: "Wets",
};

function judgment({ suits, soon }: Conditions): string {
  const names = suits.map((tires, i) =>
    i === 0 ? TIRES[tires] : TIRES[tires].toLowerCase(),
  );
  const now =
    names.length === 1
      ? `It looks like a track for ${names[0].toLowerCase()}.`
      : `${names.join(" or ")}? It is too close to call.`;
  return soon ? `${now} It could soon suit ${TIRES[soon].toLowerCase()}.` : now;
}

const lapTime = (time: number) =>
  `${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, "0")}`;

function Pace({ tires, cars, time, change }: TirePace) {
  const moved = change !== null && Math.abs(change) >= 0.05;
  return (
    <li>
      <span>{TIRES[tires]}</span> <strong>{lapTime(time)}</strong>{" "}
      <span className={styles.muted}>
        {moved &&
          `${Math.abs(change).toFixed(1)} s ${change > 0 ? "slower" : "quicker"} than last lap, `}
        {cars} {cars === 1 ? "car" : "cars"}
      </span>
    </li>
  );
}

function sinceLastLap({ seconds, change }: TireGap): string {
  if (change === null || Math.abs(change) < 0.05) return "";
  // The other tires were the quicker ones a lap ago.
  if (change > seconds) return ", but slower last lap";
  return `, ${Math.abs(change).toFixed(1)} s ${change > 0 ? "more" : "less"} than last lap`;
}

function Gap(gap: TireGap) {
  const level = gap.seconds < 0.05;
  return (
    <li>
      {TIRES[gap.quicker]}{" "}
      <strong>
        {level ? "as quick as" : `${gap.seconds.toFixed(1)} s a lap quicker`}
      </strong>{" "}
      {!level && "than "}
      {TIRES[gap.slower].toLowerCase()}
      {!level && <span className={styles.muted}>{sinceLastLap(gap)}</span>}
    </li>
  );
}

/** The sky, how the track looks, and how quick each kind of tires is on it. */
export function ConditionsBar({ conditions }: { conditions: Conditions }) {
  const { sky, look, trend, range, suits, pace, gaps, onlyTires } = conditions;
  const [from, to] = range;
  return (
    <section className={styles.conditions} aria-label="Weather and track">
      <div>
        <p className={styles.sky}>{sky}</p>
        <p>
          Track <strong>{look.toLowerCase()}</strong> {TRENDS[trend]}
        </p>
      </div>
      <div aria-hidden>
        <div className={styles.zones}>
          {conditions.zones.map(({ tires, share }) => (
            <span
              key={tires}
              data-tires={tires}
              data-on={suits.includes(tires) || undefined}
              style={{ flexGrow: share }}
            >
              {TIRES[tires]}
            </span>
          ))}
          <span
            className={styles.now}
            style={{ left: `${from}%`, right: `${100 - to}%` }}
          />
        </div>
      </div>
      <p className={styles.outlook}>{judgment(conditions)}</p>
      {pace.length > 0 && (
        <ul className={styles.tirePace} aria-label="Typical lap times by tires">
          {pace.map((row) => (
            <Pace key={row.tires} {...row} />
          ))}
        </ul>
      )}
      {gaps.length > 0 && (
        <ul
          className={styles.tirePace}
          aria-label="Average gap between kinds of tires"
        >
          {gaps.map((gap) => (
            <Gap key={`${gap.quicker}-${gap.slower}`} {...gap} />
          ))}
        </ul>
      )}
      {onlyTires && (
        <p className={`${styles.outlook} ${styles.muted}`}>
          Every timed car is on {TIRES[onlyTires].toLowerCase()}, so there is no
          gap to compare yet.
        </p>
      )}
    </section>
  );
}
