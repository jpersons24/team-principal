"use client";

import { useCallback, useMemo, useState } from "react";
import { saveOpening, useOpening } from "@/db/local-opening";
import { readSave, useSave, writeSave } from "@/db/local-save";
import { startUpgrade } from "@/game/facilities";
import { createOffers } from "@/game/offers";
import {
  createOpening,
  createSaveGame,
  isComplete,
  type Opening,
} from "@/game/opening";
import { nextRace } from "@/game/race-day";
import { settleRace } from "@/game/settle";
import { signSponsor } from "@/game/sponsors";
import { startTraining } from "@/game/training";
import type { RaceReport } from "@/sim/race-types";
import type { FacilityId, SaveGame, TrainedRating } from "@/sim/types";
import { SeasonCampus } from "./campus/season-campus";
import { leaveBuilding, useAtRace } from "./campus/use-building";
import styles from "./game.module.css";
import { Checklist } from "./opening/checklist";
import { RestartButton } from "./opening/restart-button";
import { TeamNameForm } from "./opening/team-name-form";
import { RaceDay } from "./race/race-day";
import type { RaceStore } from "./race/race-store";

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

function restart(): void {
  leaveBuilding();
  writeSave(null);
  saveOpening(null);
}

function Season({ opening }: { opening: Opening }) {
  const stored = useSave();
  const start = useMemo(
    () =>
      isComplete(opening, createOffers(opening.seed))
        ? createSaveGame(opening)
        : null,
    [opening],
  );
  const save = stored?.seed === opening.seed ? stored : start;
  const setup = useMemo(() => save && nextRace(save), [save]);
  const atRace = useAtRace();
  // Kept here so a trip back to the campus does not end the race.
  const [store, setStore] = useState<RaceStore | null>(null);
  const finish = useCallback(
    (round: number, report: RaceReport) => {
      // Read again, as another tab may have finished this race already.
      const latest = readSave();
      const now = latest?.seed === opening.seed ? latest : start;
      if (now?.racesCompleted === round - 1) writeSave(settleRace(now, report));
    },
    [opening, start],
  );

  const spend = (change: (save: SaveGame) => SaveGame) => {
    // Read again, so two tabs cannot spend the same points.
    const latest = readSave();
    const now = latest?.seed === opening.seed ? latest : start;
    if (now) writeSave(change(now));
  };
  const upgrade = (id: FacilityId) => spend((now) => startUpgrade(now, id));
  const train = (driverId: string, rating: TrainedRating) =>
    spend((now) => startTraining(now, driverId, rating));

  const sign = (talks: string, offer: string) =>
    spend((now) => signSponsor(now, talks, offer));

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
  if (atRace && (store || setup)) {
    return (
      <RaceDay
        save={save}
        setup={setup}
        store={store}
        onChange={setStore}
        onFinish={finish}
      />
    );
  }
  const underWay = store !== null && store.round > save.racesCompleted;
  return (
    <SeasonCampus
      save={save}
      onUpgrade={upgrade}
      onTrain={train}
      onSign={sign}
      start={
        setup && (
          <div className={styles.actions}>
            <a
              href="#race"
              className={styles.primary}
              onClick={() => !underWay && setStore(null)}
            >
              {underWay ? "Return to the Race" : "Start Race Weekend"}{" "}
              <span aria-hidden>&gt;&gt;</span>
            </a>
          </div>
        )
      }
      corner={<RestartButton onRestart={restart} />}
    />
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
          writeSave(null);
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
