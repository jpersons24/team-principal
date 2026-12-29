"use client";

import { saveOpening, useOpening } from "@/db/local-opening";
import { createOpening } from "@/game/opening";
import { Checklist } from "./checklist";
import styles from "./opening.module.css";
import { SeasonReady } from "./season-ready";
import { TeamNameForm } from "./team-name-form";

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export function Game() {
  const saved = useOpening();

  if (saved === undefined) return <main className={styles.title} aria-busy />;
  if (saved === null) {
    return (
      <TeamNameForm
        onSubmit={(name) =>
          saveOpening({
            opening: createOpening(newSeed(), name),
            started: false,
          })
        }
      />
    );
  }

  const { opening, started } = saved;
  if (started) {
    return (
      <SeasonReady opening={opening} onRestart={() => saveOpening(null)} />
    );
  }
  return (
    <Checklist
      opening={opening}
      onChange={(next) => saveOpening({ opening: next, started: false })}
      onStart={() => saveOpening({ opening, started: true })}
      onRestart={() => saveOpening(null)}
    />
  );
}
