"use client";

import { useEffect, useState } from "react";
import type { PlanChoice } from "@/game/race-day";
import type { RaceReport, RaceSetup } from "@/sim/race-types";
import type { RaceRecord, SaveGame } from "@/sim/types";
import styles from "./race.module.css";
import { RaceScreen } from "./race-screen";
import { RaceStore } from "./race-store";
import { StrategyScreen } from "./strategy-screen";

/** Milliseconds the way to the grid covers the screen, and then clears it. */
const CLOSING = 1500;
const OPENING = 600;

/** From picking a strategy to the checkered flag. */
export function RaceDay({
  save,
  setup,
  store,
  onChange,
  onFinish,
}: {
  save: SaveGame;
  /** The next race, or null once the season is over. */
  setup: RaceSetup | null;
  /** The race under way, if there is one. */
  store: RaceStore | null;
  onChange: (store: RaceStore | null) => void;
  onFinish: (round: number, report: RaceReport, record: RaceRecord) => void;
}) {
  /** The race that is about to appear from behind the curtain. */
  const [next, setNext] = useState<RaceStore | null>(null);

  useEffect(() => {
    if (!next) return;
    const timer = next === store ? OPENING : CLOSING;
    const id = setTimeout(
      () => (next === store ? setNext(null) : onChange(next)),
      timer,
    );
    return () => clearTimeout(id);
  }, [next, store, onChange]);

  const start = (chosen: Record<string, PlanChoice>) => {
    if (!setup || next) return;
    setNext(new RaceStore(setup, save.racesCompleted + 1, chosen));
  };

  return (
    <>
      {store ? (
        <RaceScreen
          store={store}
          save={save}
          onFinish={onFinish}
          onLeave={() => onChange(null)}
        />
      ) : (
        setup && <StrategyScreen setup={setup} onStart={start} />
      )}
      {next && (
        <div
          className={styles.curtain}
          data-opening={next === store || undefined}
          role="status"
        >
          <p>
            <strong>{next.setup.track.grandPrix}</strong>
            <span>Cars to the grid</span>
          </p>
        </div>
      )}
    </>
  );
}
