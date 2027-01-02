import { expectTrack, readTrack, usualError } from "../sim/forecast.ts";
import type { RaceState } from "../sim/race-types.ts";
import {
  bestCompoundClass,
  INTERMEDIATE_LIMIT,
  isDry,
  SLICKS_LIMIT,
} from "../sim/tires.ts";
import { rainNow } from "../sim/weather.ts";
import { hasShown, lapsDone, placeOf, type LiveRace } from "./race-day.ts";
import { skyFor, type Sky, type TrackTires } from "./weather-outlook.ts";

// What the pit wall can tell about the weather and the track right now. It is a
// judgment, as in real racing: what the sky does, how the track looks, and how
// quick everyone is on the tires they have.

/** How a track looks, without a number that nobody could measure. */
export type TrackLook =
  "Dry" | "Damp in places" | "Damp" | "Wet" | "Very wet" | "Standing water";

function lookOf(wetness: number): TrackLook {
  if (wetness === 0) return "Dry";
  if (wetness < 0.1) return "Damp in places";
  if (wetness < 0.28) return "Damp";
  if (wetness < 0.55) return "Wet";
  return wetness < 0.85 ? "Very wet" : "Standing water";
}

/** How quick the cars on one kind of tires are. */
export interface TirePace {
  tires: TrackTires;
  cars: number;
  /** Seconds for the average of their latest laps, to a tenth. */
  time: number;
  /** Seconds gained or lost on the lap before by the same cars. */
  change: number | null;
}

/** How much quicker one kind of tires is than the next kind in use. */
export interface TireGap {
  quicker: TrackTires;
  slower: TrackTires;
  /** Seconds a lap. */
  seconds: number;
  /** Seconds the gap grew since the lap before, or shrank if below 0. */
  change: number | null;
}

export interface Conditions {
  sky: Sky;
  look: TrackLook;
  trend: "drying" | "wetter" | "steady";
  /** Where the track may be between soaked at 0 and dry at 100. */
  range: [from: number, to: number];
  /** The tires it may suit. More than one if that is too close to call. */
  suits: TrackTires[];
  /** Tires it could come to suit in the next laps if the sky stays as it is. */
  soon: TrackTires | null;
  /** The part of the scale that suits each kind, wettest first. */
  zones: { tires: TrackTires; share: number }[];
  /** Lap times by kind of tires, quickest first. */
  pace: TirePace[];
  /** Gaps between neighboring kinds of tires, from wets to slicks. */
  gaps: TireGap[];
  /** The only kind in use on a track that may suit others, so no gap shows. */
  onlyTires: TrackTires | null;
}

/** How far the leader is around the lap that is being shown. */
function shareOfLap(race: LiveRace): number {
  const { state, clock, lapEnd } = race;
  const [leader] = state.order;
  if (!leader || clock >= lapEnd) return 1;
  const share = placeOf(race, leader).distance - (state.lap - 1);
  return Math.min(1, Math.max(0, share));
}

/**
 * The race as far as the sky has shown it. The lap under way is worked out in
 * full, so rain that starts or stops later on it must stay a secret.
 */
export function asSeen(race: LiveRace): RaceState {
  const { state } = race;
  const change = state.weather[state.lap]?.change;
  return change && shareOfLap(race) < change.at
    ? { ...state, lap: state.lap - 1 }
    : state;
}

/** True while nobody can be sure what the track will do. */
export function isUnsettled(race: LiveRace): boolean {
  const { weather, lap } = asSeen(race);
  return weather[lap].wetness > 0 || rainNow(weather[lap]) > 0;
}

const kindFor = (wetness: number): TrackTires => {
  const best = bestCompoundClass(wetness);
  return best === "dry" ? "slicks" : best;
};

const ZONES: Conditions["zones"] = [
  { tires: "wet", share: 1 - INTERMEDIATE_LIMIT },
  { tires: "intermediate", share: INTERMEDIATE_LIMIT - SLICKS_LIMIT },
  { tires: "slicks", share: SLICKS_LIMIT },
];

/** Laps ahead that the pit wall dares to say anything about. */
const SOON = 5;

const average = (list: number[]) =>
  list.reduce((sum, n) => sum + n, 0) / list.length;

const middle = (list: number[]) =>
  list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)];

/** Lap times on slicks, intermediates and wets, as the timing screen has them. */
function paceByTires(race: LiveRace): { lap: number; pace: TirePace[] } {
  const { state } = race;
  const shown = new Map<string, { time: number; before: number | null }[]>();
  const kinds: TrackTires[] = ["slicks", "intermediate", "wet"];
  const done = lapsDone(race);
  let from = done;
  for (const lap of [done, done - 1]) {
    if (lap < 1) break;
    from = lap;
    const rowsOf = (n: number) => state.laps.filter((row) => row.lap === n);
    const before = new Map(rowsOf(lap - 1).map((r) => [r.driverId, r]));
    shown.clear();
    for (const row of rowsOf(lap)) {
      // A lap with a stop says nothing about the tires.
      if (row.tireAge === 0 || !hasShown(race, row.driverId, lap)) continue;
      const last = before.get(row.driverId);
      const same = last && last.tireAge > 0 && last.compound === row.compound;
      const kind = isDry(row.compound) ? "slicks" : row.compound;
      const list = shown.get(kind) ?? [];
      list.push({ time: row.time, before: same ? last.time : null });
      shown.set(kind, list);
    }
    const counted = [...shown.values()].reduce((n, l) => n + l.length, 0);
    // Most cars have yet to finish the latest lap: use the one before.
    if (counted >= state.order.length / 2) break;
  }
  const pace = kinds
    .flatMap((tires): TirePace[] => {
      const list = shown.get(tires);
      if (!list) return [];
      const changes = list.flatMap(({ time, before }) =>
        before === null ? [] : [time - before],
      );
      return [
        {
          tires,
          cars: list.length,
          // To a tenth, so that the gaps match the times on the screen.
          time: Math.round(average(list.map((l) => l.time)) * 10) / 10,
          change: changes.length > 0 ? middle(changes) : null,
        },
      ];
    })
    .sort((a, b) => a.time - b.time);
  return { lap: from, pace };
}

/** What changing from one kind of tires to the next would be worth a lap. */
function gapsBetween(race: LiveRace, lap: number, pace: TirePace[]): TireGap[] {
  // The standing start and the safety car hide what the tires can do.
  const raced = (n: number) =>
    n > 1 && race.state.conditions[n - 1]?.safetyCar === false;
  if (!raced(lap)) return [];
  const inUse = ZONES.flatMap(
    ({ tires }) => pace.find((row) => row.tires === tires) ?? [],
  );
  return inUse.slice(1).map((drier, i) => {
    const wetter = inUse[i];
    const [quick, slow] =
      wetter.time < drier.time ? [wetter, drier] : [drier, wetter];
    return {
      quicker: quick.tires,
      slower: slow.tires,
      seconds: slow.time - quick.time,
      change:
        raced(lap - 1) && quick.change !== null && slow.change !== null
          ? slow.change - quick.change
          : null,
    };
  });
}

/** What can be seen from the pit wall. Nothing in it is exact. */
export function describeConditions(race: LiveRace): Conditions {
  const state = asSeen(race);
  const { lap, weather, setup } = state;
  const entry = race.state.cars.find((c) => c.isPlayer)!.entry;
  const falling = rainNow(weather[lap]);

  // The track changes all the time, not just at the line.
  const now = readTrack(state, entry, lap);
  const before = lap > 0 ? readTrack(state, entry, lap - 1) : now;
  const share = state === race.state ? shareOfLap(race) : 1;
  const wetness = before + (now - before) * share;

  const mixed = race.state.conditions.at(-1)?.mixed;
  const doubt = wetness === 0 ? 0 : usualError(entry, mixed) * 1.3;
  const [dry, wet] = [
    Math.max(0, wetness - doubt),
    Math.min(1, wetness + doubt),
  ];
  const suits = [...new Set([dry, wetness, wet].map(kindFor))];
  const later = expectTrack(
    state,
    entry,
    Math.min(setup.track.laps, lap + SOON),
  );
  const soon = kindFor(later);
  const { lap: timed, pace } = paceByTires(race);
  return {
    sky: skyFor(falling),
    look: lookOf(wetness),
    trend:
      falling > wetness + 0.05
        ? "wetter"
        : wetness > 0 && falling < wetness - 0.03
          ? "drying"
          : "steady",
    range: [Math.round((1 - wet) * 100), Math.round((1 - dry) * 100)],
    suits,
    soon: suits.includes(soon) ? null : soon,
    zones: ZONES,
    pace,
    gaps: gapsBetween(race, timed, pace),
    onlyTires:
      pace.length === 1 && (wetness > 0 || falling > 0) ? pace[0].tires : null,
  };
}
