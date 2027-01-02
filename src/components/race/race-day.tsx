"use client";

import type { RaceReport, RaceSetup } from "@/sim/race-types";
import type { RaceRecord, SaveGame } from "@/sim/types";
import { RaceScreen } from "./race-screen";
import { RaceStore } from "./race-store";
import { StrategyScreen } from "./strategy-screen";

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
  if (store) {
    return (
      <RaceScreen
        store={store}
        save={save}
        onFinish={onFinish}
        onLeave={() => onChange(null)}
      />
    );
  }
  if (!setup) return null;
  return (
    <StrategyScreen
      setup={setup}
      onStart={(chosen) =>
        onChange(new RaceStore(setup, save.racesCompleted + 1, chosen))
      }
    />
  );
}
