import type { RaceReport, RaceSetup } from "../sim/race-types.ts";
import { plansFor, simulateRace } from "../sim/race.ts";
import { createEntries, raceSeed, simulateSeason } from "../sim/season.ts";
import { withTuning } from "../sim/tuning.ts";
import {
  buildWorld,
  PLAYER_ID,
  type Batch,
  type LabSettings,
} from "./settings.ts";
import { summarize, type Sample } from "./stats.ts";

// A batch is split into samples: one race, or one whole season. Each depends
// only on its number, so they can run in any order and on any thread.

/** Runs the player's cars the way the settings say, and follows all advice. */
function runnerFor({ player }: LabSettings) {
  return (setup: RaceSetup): RaceReport => {
    const own = setup.entries.flatMap((entry, index) =>
      entry.teamId === PLAYER_ID ? [{ id: entry.driver.id, index }] : [],
    );
    const plans =
      player.plan === "balanced"
        ? undefined
        : Object.fromEntries(
            own.map(({ id, index }) => [
              id,
              plansFor(setup, index)[player.plan],
            ]),
          );
    const pace = Object.fromEntries(own.map(({ id }) => [id, player.pace]));
    return simulateRace(
      { ...setup, plans },
      player.pace === "hold" ? undefined : () => ({ pace }),
    );
  };
}

/** Runs samples `from` up to, but not including, `to`. */
export function simulateSamples(
  settings: LabSettings,
  batch: Batch,
  from: number,
  to: number,
): Sample[] {
  const { teams, drivers, calendar } = buildWorld(settings);
  const runRace = runnerFor(settings);
  const fixed = calendar.findIndex((t) => t.id === batch.trackId);

  const runSample = (i: number): RaceReport[] => {
    if (batch.mode === "seasons") {
      return simulateSeason({
        seed: batch.seed + i,
        teams,
        drivers,
        calendar,
        playerTeamId: PLAYER_ID,
        runRace,
      }).races;
    }
    const round = fixed >= 0 ? fixed : i % calendar.length;
    const season = fixed >= 0 ? i : Math.floor(i / calendar.length);
    return [
      runRace({
        seed: raceSeed(batch.seed + season, round + 1),
        track: calendar[round],
        entries: createEntries(teams, drivers),
        playerDriverIds: settings.player.drivers,
      }),
    ];
  };

  return withTuning(settings.tuning, () =>
    Array.from({ length: to - from }, (_, n) =>
      summarize(runSample(from + n), batch.mode),
    ),
  );
}
