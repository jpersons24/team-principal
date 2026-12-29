"use client";

import { useMemo } from "react";
import { saveOpening, useOpening } from "@/db/local-opening";
import { createOffers } from "@/game/offers";
import {
  createOpening,
  createSaveGame,
  isComplete,
  type Opening,
} from "@/game/opening";
import { SeasonCampus } from "./campus/season-campus";
import { leaveBuilding } from "./campus/use-building";
import styles from "./game.module.css";
import { Checklist } from "./opening/checklist";
import { RestartButton } from "./opening/restart-button";
import { TeamNameForm } from "./opening/team-name-form";

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

function restart(): void {
  leaveBuilding();
  saveOpening(null);
}

function Season({ opening }: { opening: Opening }) {
  const save = useMemo(
    () =>
      isComplete(opening, createOffers(opening.seed))
        ? createSaveGame(opening)
        : null,
    [opening],
  );
  if (!save) {
    return (
      <main className={styles.title}>
        <h1>{opening.teamName}</h1>
        <p className={styles.lead}>
          This team was saved by an older version of the game and can no longer
          be loaded.
        </p>
        <RestartButton onRestart={restart} />
      </main>
    );
  }
  return (
    <SeasonCampus save={save} extra={<RestartButton onRestart={restart} />} />
  );
}

export function Game() {
  const saved = useOpening();

  if (saved === undefined) return <main className={styles.title} aria-busy />;
  if (saved === null) {
    return (
      <TeamNameForm
        onSubmit={(name) => {
          leaveBuilding();
          saveOpening({
            opening: createOpening(newSeed(), name),
            started: false,
          });
        }}
      />
    );
  }

  const { opening, started } = saved;
  if (started) return <Season opening={opening} />;
  return (
    <Checklist
      opening={opening}
      onChange={(next) => saveOpening({ opening: next, started: false })}
      onStart={() => saveOpening({ opening, started: true })}
      onRestart={restart}
    />
  );
}
