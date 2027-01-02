import { DRIVER_POOL, RACE_DRIVERS } from "../data/drivers.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import type { RaceReport, RaceSetup } from "../sim/race-types.ts";
import { advanceLap, createRace, createReport } from "../sim/race.ts";
import { RACE_RULES } from "../sim/rules.ts";
import type {
  CompletedRace,
  Driver,
  RaceRecord,
  ResultRow,
} from "../sim/types.ts";
import type { LiveRace, Orders } from "./race-day.ts";

// Every lap of a race takes far more room than a browser has for a season. As
// luck depends on the seed alone, it is enough to keep what went into the race
// and run it again when someone wants to see more than the results.

const KNOWN_DRIVERS = new Map<string, Driver>(
  [...RACE_DRIVERS, ...DRIVER_POOL].map((d) => [d.id, d]),
);

/** Only the orders that were given. Most laps have none. */
function given(orders: Orders): Partial<Orders> {
  return Object.fromEntries(
    Object.entries(orders).filter(([, o]) => Object.keys(o).length > 0),
  );
}

/** What it takes to run a race again, once it is over. */
export function recordRace({ state, orders }: LiveRace): RaceRecord {
  const { seed, entries, playerDriverIds = [], plans = {} } = state.setup;
  return structuredClone({
    rules: RACE_RULES,
    seed,
    entries: entries.map(({ driver, ...entry }) => ({
      driverId: driver.id,
      ratings: driver.ratings,
      ...entry,
    })),
    playerDriverIds,
    plans,
    orders: orders
      .map((o, i) => ({ lap: i + 1, ...given(o) }))
      .filter((o) => Object.keys(o).length > 1),
  });
}

function setupFrom(trackId: string, record: RaceRecord): RaceSetup | null {
  const track = CALENDAR_2026.find((t) => t.id === trackId);
  const entries = record.entries.flatMap(({ driverId, ratings, ...entry }) => {
    const driver = KNOWN_DRIVERS.get(driverId);
    return driver ? { ...entry, driver: { ...driver, ratings } } : [];
  });
  if (!track || entries.length < record.entries.length) return null;
  const { seed, playerDriverIds, plans } = record;
  return { seed, track, entries, playerDriverIds, plans };
}

/** The same race, apart from the last digits, which can differ by browser. */
function sameResults(a: ResultRow[], b: ResultRow[]): boolean {
  return (
    a.length === b.length &&
    a.every((row, i) => {
      const other = b[i];
      return (
        row.driverId === other.driverId &&
        row.grid === other.grid &&
        row.lapsCompleted === other.lapsCompleted &&
        row.stops === other.stops &&
        row.retired === other.retired &&
        Math.abs(row.totalTime - other.totalTime) < 0.001
      );
    })
  );
}

/**
 * Every lap of a finished race, or null if that is no longer known: the race
 * is from before there were records, or the rules have changed since.
 */
export function replayRace({
  trackId,
  results,
  record,
}: CompletedRace): RaceReport | null {
  if (record?.rules !== RACE_RULES) return null;
  const setup = setupFrom(trackId, record);
  if (!setup) return null;
  const orders = new Map(record.orders.map((o) => [o.lap, o]));
  const state = createRace(setup);
  while (!state.finished) advanceLap(state, orders.get(state.lap + 1));
  const report = createReport(state);
  return sameResults(report.results, results) ? report : null;
}
