import { useMemo } from "react";
import { formatMoney } from "@/game/money";
import { winterOutlook } from "@/game/winter";
import type { SaveGame } from "@/sim/types";
import styles from "../game.module.css";
import { Card } from "../ui/pieces";

/** Shown while the team is heading for a winter it cannot pay for. */
export function WinterWarning({ save }: { save: SaveGame }) {
  const left = useMemo(() => winterOutlook(save), [save]);
  if (left === null || left >= 0) return null;
  return (
    <div className={styles.risk}>
      <Card title="Next Season Is at Risk" tone="warning">
        <p>
          At this rate you will be about {formatMoney(-left)} short of the
          cheapest team for {save.season + 1}. If you are still short after the
          last race, your team is over.
        </p>
      </Card>
    </div>
  );
}
