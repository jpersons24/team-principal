"use client";

import { useCallback, useMemo, useState } from "react";
import { saveOpening, useOpening } from "@/db/local-opening";
import { readSave, useSave, writeSave } from "@/db/local-save";
import { swapDriver } from "@/game/driver-swap";
import { answerMessage } from "@/game/events";
import { acceptRescue, needsRescue } from "@/game/rescue";
import { hire, trainCrew } from "@/game/staff";
import { startPart } from "@/game/car-parts";
import { startUpgrade } from "@/game/facilities";
import { createOffers } from "@/game/offers";
import {
  createOpening,
  createSaveGame,
  isComplete,
  type Opening,
} from "@/game/opening";
import { nextRace } from "@/game/race-day";
import { NEWER_SAVE, type SaveProblem } from "@/game/save-upgrades";
import type { Calls } from "@/game/morale";
import { settleRace } from "@/game/settle";
import { signSponsor } from "@/game/sponsors";
import { chooseForWinter, startNextSeason, startWinter } from "@/game/winter";
import { startTraining } from "@/game/training";
import type { RaceReport } from "@/sim/race-types";
import type {
  CarPart,
  FacilityId,
  RaceRecord,
  SaveGame,
  TrainedRating,
} from "@/sim/types";
import { SeasonCampus } from "./campus/season-campus";
import { leaveBuilding, useAtRace } from "./campus/use-building";
import styles from "./game.module.css";
import { Checklist } from "./opening/checklist";
import { RestartButton } from "./opening/restart-button";
import { WinterChecklist } from "./opening/winter-checklist";
import { TeamNameForm } from "./opening/team-name-form";
import { RaceDay } from "./race/race-day";
import type { RaceStore } from "./race/race-store";
import { SeasonWrap } from "./wrap/season-wrap";

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

function restart(): void {
  leaveBuilding();
  writeSave(null);
  saveOpening(null);
}

/**
 * The save to play on with. None if what is stored cannot be read, so that
 * nothing is written on top of it.
 */
function current(
  stored: SaveGame | SaveProblem | null,
  opening: Opening,
  start: SaveGame | null,
): SaveGame | null {
  if (typeof stored === "string") return null;
  return stored?.seed === opening.seed ? stored : start;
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
  const problem = typeof stored === "string" ? stored : null;
  const save = current(stored ?? null, opening, start);
  const setup = useMemo(() => save && nextRace(save), [save]);
  const atRace = useAtRace();
  // Kept here so a trip back to the campus does not end the race.
  const [store, setStore] = useState<RaceStore | null>(null);
  const finish = useCallback(
    (round: number, report: RaceReport, record: RaceRecord, calls: Calls) => {
      // Read again, as another tab may have finished this race already.
      const now = current(readSave(), opening, start);
      if (now?.racesCompleted === round - 1) {
        writeSave(settleRace(now, report, record, calls));
      }
    },
    [opening, start],
  );

  const spend = (change: (save: SaveGame) => SaveGame) => {
    // Read again, so two tabs cannot spend the same points.
    const now = current(readSave(), opening, start);
    if (now) writeSave(change(now));
  };
  const upgrade = (id: FacilityId) => spend((now) => startUpgrade(now, id));
  const train = (driverId: string, rating: TrainedRating) =>
    spend((now) => startTraining(now, driverId, rating));

  const develop = (part: CarPart, rushed: boolean) =>
    spend((now) => startPart(now, part, rushed));
  const sign = (talks: string, offer: string) =>
    spend((now) => signSponsor(now, talks, offer));

  if (!save) {
    return (
      <main className={styles.title}>
        <h1>{opening.teamName}</h1>
        <p className={styles.lead}>
          {problem === NEWER_SAVE
            ? "This team was saved by a newer version of the game. Load the page again to get that version."
            : "This team’s save cannot be read, so it can no longer be loaded."}
        </p>
        {problem === NEWER_SAVE && (
          <button
            type="button"
            className={styles.primary}
            onClick={() => location.reload()}
          >
            Load again
          </button>
        )}
        <RestartButton onRestart={restart} />
      </main>
    );
  }
  if (save.ended) return <SeasonWrap save={save} onRestart={restart} />;
  // A team without money has to take a deal first. A race that is under way
  // or just over can still be seen.
  if (atRace && (store || (setup && !needsRescue(save)))) {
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
  if (save.winter) {
    return (
      <WinterChecklist
        save={save}
        onChoose={(change) => spend((now) => chooseForWinter(now, change))}
        onStart={() => {
          // The last race of the old season must not look like one under way.
          setStore(null);
          spend(startNextSeason);
        }}
        onRestart={restart}
      />
    );
  }
  const underWay = store !== null && store.round > save.racesCompleted;
  return (
    <SeasonCampus
      save={save}
      onUpgrade={upgrade}
      onTrain={train}
      onDevelop={develop}
      onSign={sign}
      onHire={(role, name) => spend((now) => hire(now, role, name))}
      onTrainCrew={() => spend(trainCrew)}
      onSwap={(oldId, newId) => spend((now) => swapDriver(now, oldId, newId))}
      onRescue={(kind) => spend((now) => acceptRescue(now, kind))}
      onAnswer={(choice) => spend((now) => answerMessage(now, choice))}
      onContinue={() => {
        spend(startWinter);
        window.scrollTo({ top: 0 });
      }}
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
