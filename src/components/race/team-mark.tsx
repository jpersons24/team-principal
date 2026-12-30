import { TEAM_COLORS } from "@/data/teams";
import styles from "./race.module.css";

/** The team's color, matching its dots on the map. */
export function TeamMark({ teamId }: { teamId: string }) {
  return (
    <span
      className={styles.teamMark}
      style={{ background: TEAM_COLORS[teamId] ?? "var(--accent)" }}
    />
  );
}
