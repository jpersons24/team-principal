"use client";

import { useState } from "react";
import styles from "../game.module.css";

/** Asks once more before throwing the team away. */
export function RestartButton({ onRestart }: { onRestart: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button
        type="button"
        className={styles.quiet}
        onClick={() => setAsking(true)}
      >
        Start over
      </button>
    );
  }
  return (
    <div className={styles.confirm}>
      <p>This deletes your team and everything it has done.</p>
      <button type="button" className={styles.quiet} onClick={onRestart}>
        Delete team
      </button>
      <button
        type="button"
        className={styles.quiet}
        autoFocus
        onClick={() => setAsking(false)}
      >
        Keep team
      </button>
    </div>
  );
}
