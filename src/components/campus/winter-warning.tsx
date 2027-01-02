import { useMemo } from "react";
import { formatMoney } from "@/game/money";
import { winterOutlook } from "@/game/winter";
import type { SaveGame } from "@/sim/types";
import styles from "../game.module.css";

/** Shown while the team is heading for a winter it cannot pay for. */
export function WinterWarning({ save }: { save: SaveGame }) {
  const left = useMemo(() => winterOutlook(save), [save]);
  if (left === null || left >= 0) return null;
  return (
    <section>
      <h3>Next Season Is at Risk</h3>
      <p className={styles.debt}>
        At this rate you will be about {formatMoney(-left)} short of the
        cheapest team for {save.season + 1}. If you are still short after the
        last race, your team is over.
      </p>
    </section>
  );
}
