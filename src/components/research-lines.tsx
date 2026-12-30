import { researchTotal } from "@/game/facilities";
import type { RaceResearch } from "@/sim/types";
import styles from "./game.module.css";
import { ordinal } from "./ordinal";

/** The research points of a race, and what they were for. */
export function ResearchLines({
  research,
  now,
}: {
  research: RaceResearch;
  /** Points to spend, with these included. */
  now: number;
}) {
  const { expected, distance, places, director } = research;
  const lines = [
    ["Distance covered", distance],
    [`Beating the ${ordinal(expected)} place expected of the car`, places],
    ["Technical director", director],
  ] as const;
  return (
    <dl className={styles.moneyLines}>
      {lines.map(([label, points]) => (
        <div key={label} data-part>
          <dt>{label}</dt>
          <dd>+{points}</dd>
        </div>
      ))}
      <div data-result="profit">
        <dt>Earned in this race</dt>
        <dd>+{researchTotal(research)}</dd>
      </div>
      <div data-total>
        <dt>Points to spend</dt>
        <dd>{now}</dd>
      </div>
    </dl>
  );
}
