"use client";

import type { RaceSetup } from "@/sim/race-types";
import { RaceScreen } from "./race-screen";
import { RaceStore } from "./race-store";
import { StrategyScreen } from "./strategy-screen";

/** From picking a strategy to the checkered flag. */
export function RaceDay({
  setup,
  store,
  onChange,
}: {
  setup: RaceSetup;
  /** The race under way, if there is one. */
  store: RaceStore | null;
  onChange: (store: RaceStore | null) => void;
}) {
  if (store) {
    return <RaceScreen store={store} onAgain={() => onChange(null)} />;
  }
  return (
    <StrategyScreen
      setup={setup}
      onStart={(chosen) => onChange(new RaceStore(setup, chosen))}
    />
  );
}
