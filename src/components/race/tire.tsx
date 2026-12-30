import type { Compound } from "@/sim/types";
import styles from "./race.module.css";

export const TIRE_LABELS: Record<Compound, string> = {
  soft: "Soft",
  medium: "Medium",
  hard: "Hard",
  intermediate: "Intermediate",
  wet: "Wet",
};

/** The colored ring with a letter, as on the side of a real tire. */
export function Tire({ compound }: { compound: Compound }) {
  const label = TIRE_LABELS[compound];
  return (
    <span className={styles.tire} data-tire={compound} title={label}>
      <span aria-hidden>{label[0]}</span>
      <span className={styles.hidden}>{label}</span>
    </span>
  );
}
