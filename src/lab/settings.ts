import { DRIVER_POOL, RACE_DRIVERS } from "../data/drivers.ts";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "../data/teams.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import { POLICY_NAMES, type PolicyName } from "../game/autoplay.ts";
import { GAME_PRICES, type Prices } from "../game/prices.ts";
import { GAME_TUNING, type Tuning } from "../sim/tuning.ts";
import type {
  Driver,
  DriverRatings,
  PlanStyle,
  Team,
  Track,
} from "../sim/types.ts";

// What can be changed in the lab. Only differences from the game are kept, so
// settings stay good when the game's own numbers move on.

/** Multiplies a number of every circuit, where 1 leaves it as it is. */
export interface CircuitScale {
  rainChance: number;
  safetyCarChance: number;
  overtaking: number;
  tireWear: number;
  pitLoss: number;
}

export interface TeamRatings {
  aero: number;
  engine: number;
  reliability: number;
  strategist: number;
  pitCrew: number;
}

export type LabPace = "push" | "hold" | "save";

export interface LabSettings {
  tuning: Partial<Tuning>;
  circuits: Partial<CircuitScale>;
  teams: Record<string, Partial<TeamRatings>>;
  drivers: Record<string, Partial<DriverRatings>>;
  /** Who drives for the player's team, and how its races are run. */
  player: { drivers: [string, string]; plan: PlanStyle; pace: LabPace };
  /** Only for full games. */
  prices: Partial<Prices>;
  /** How the team spends its money in a full game. */
  policy: PolicyName;
}

/** Full games have money, sponsors, facilities, car parts and winters too. */
export type Mode = "races" | "seasons" | "games";

export interface Batch {
  mode: Mode;
  count: number;
  seed: number;
  /** One circuit for every race, or null to go round the calendar. */
  trackId: string | null;
  /** How long each full game goes on. Always 1 for races and seasons. */
  seasons: number;
}

/** The same batch again for several values of one setting. */
export interface Sweep {
  setting: SweepId;
  from: number;
  to: number;
  steps: number;
}

export const PLAYER_ID = SAMPLE_PLAYER_TEAM.id;
export const TEAMS: Team[] = [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM];
export const DRIVERS: Driver[] = [...RACE_DRIVERS, ...DRIVER_POOL];

/** The most that can be run at once. */
export const MOST: Record<Mode, number> = {
  races: 20_000,
  seasons: 1000,
  games: 500,
};
export const MOST_SEASONS = 20;
export const MOST_STEPS = 8;
export const LARGEST_SEED = 2 ** 32 - 1;

export const GAME_CIRCUITS: Readonly<CircuitScale> = {
  rainChance: 1,
  safetyCarChance: 1,
  overtaking: 1,
  tireWear: 1,
  pitLoss: 1,
};

export const gameSettings = (): LabSettings => ({
  tuning: {},
  circuits: {},
  teams: {},
  drivers: {},
  player: {
    drivers: [...SAMPLE_PLAYER_TEAM.driverIds],
    plan: "balanced",
    pace: "hold",
  },
  prices: {},
  policy: "balanced",
});

export interface Control<Key extends string> {
  key: Key;
  label: string;
  help?: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}

interface Group<Key extends string> {
  title: string;
  controls: Control<Key>[];
}

const share = { min: 0, max: 3, step: 0.05, unit: "×" };

export const CIRCUIT_CONTROLS: Control<keyof CircuitScale>[] = [
  { key: "rainChance", label: "Chance of rain", ...share, max: 5 },
  { key: "safetyCarChance", label: "Chance of a safety car", ...share },
  {
    key: "overtaking",
    label: "Ease of passing",
    help: "Raises or lowers every circuit, up to always easy.",
    ...share,
  },
  { key: "tireWear", label: "Tire wear", ...share, min: 0.2 },
  { key: "pitLoss", label: "Time lost in the pit lane", ...share, min: 0.2 },
];

export const TUNING_GROUPS: Group<keyof Tuning>[] = [
  {
    title: "Pace",
    controls: [
      {
        key: "carPace",
        label: "Weight of the car",
        help: "Seconds a lap for each rating point.",
        min: 0,
        max: 0.15,
        step: 0.001,
        unit: "s",
      },
      {
        key: "driverPace",
        label: "Weight of the driver",
        help: "Seconds a lap for each point of pace.",
        min: 0,
        max: 0.15,
        step: 0.001,
        unit: "s",
      },
      { key: "lapNoise", label: "Lap-to-lap variation", ...share },
      {
        key: "dayForm",
        label: "Form on the day",
        help: "How much a car's speed differs between weekends.",
        min: 0,
        max: 1,
        step: 0.01,
        unit: "s",
      },
      {
        key: "pushGain",
        label: "Gained by pushing",
        min: 0,
        max: 1.5,
        step: 0.05,
        unit: "s",
      },
      {
        key: "pushWear",
        label: "Tire wear when pushing",
        ...share,
        min: 0.5,
      },
      {
        key: "saveCost",
        label: "Lost by saving",
        min: 0,
        max: 1.5,
        step: 0.05,
        unit: "s",
      },
      {
        key: "saveWear",
        label: "Tire wear when saving",
        ...share,
        min: 0.2,
        max: 1.5,
      },
    ],
  },
  {
    title: "Tires and pit stops",
    controls: [
      {
        key: "softLife",
        label: "Soft tire life",
        min: 30,
        max: 500,
        step: 5,
        unit: "km",
      },
      {
        key: "mediumLife",
        label: "Medium tire life",
        min: 30,
        max: 500,
        step: 5,
        unit: "km",
      },
      {
        key: "hardLife",
        label: "Hard tire life",
        min: 30,
        max: 500,
        step: 5,
        unit: "km",
      },
      {
        key: "mediumOffset",
        label: "Medium slower than soft by",
        min: 0,
        max: 3,
        step: 0.05,
        unit: "s",
      },
      {
        key: "hardOffset",
        label: "Hard slower than soft by",
        min: 0,
        max: 3,
        step: 0.05,
        unit: "s",
      },
      { key: "wearCost", label: "Time lost to worn tires", ...share },
      {
        key: "cheapStop",
        label: "Pit lane time under the safety car",
        help: "As a share of the usual time.",
        min: 0,
        max: 1,
        step: 0.05,
        unit: "×",
      },
      { key: "slowStops", label: "Chance of a slow stop", ...share, max: 5 },
    ],
  },
  {
    title: "Trouble",
    controls: [
      { key: "breakdowns", label: "Chance of a breakdown", ...share, max: 5 },
      {
        key: "mistakes",
        label: "Chance of a driver mistake",
        ...share,
        max: 5,
      },
      {
        key: "crashShare",
        label: "Mistakes that end in a crash",
        help: "The share at a circuit lined with walls.",
        min: 0,
        max: 0.75,
        step: 0.05,
      },
      { key: "punctures", label: "Chance of a puncture", ...share, max: 5 },
      {
        key: "contact",
        label: "Chance of contact when passing",
        ...share,
        max: 5,
      },
    ],
  },
  {
    title: "Rival development",
    controls: [
      {
        key: "rivalGain",
        label: "Rating points gained per race",
        help: "Only counts in seasons.",
        min: 0,
        max: 1,
        step: 0.01,
      },
      {
        key: "rivalSpread",
        label: "Variation between teams",
        help: "Only counts in seasons.",
        min: 0,
        max: 1,
        step: 0.01,
      },
    ],
  },
];

const multiple = { min: 0, max: 3, step: 0.05, unit: "×" };

export const PRICE_CONTROLS: Control<keyof Prices>[] = [
  {
    key: "startingBudget",
    label: "Starting budget",
    min: 30,
    max: 150,
    step: 1,
    unit: "$M",
  },
  {
    key: "runningCost",
    label: "Running cost per race",
    help: "Without wages, which start at $0.3M.",
    min: 0,
    max: 6,
    step: 0.05,
    unit: "$M",
  },
  { key: "prizeMoney", label: "Prize money for each race", ...multiple },
  { key: "placeMoney", label: "Championship payout", ...multiple },
  { key: "sponsorPay", label: "Sponsor pay", ...multiple },
  { key: "engines", label: "Engine prices", ...multiple },
  {
    key: "salaries",
    label: "Salaries",
    help: "Drivers, technical directors and staff.",
    ...multiple,
  },
  { key: "parts", label: "Car part prices", ...multiple },
  { key: "facilities", label: "Facility prices", ...multiple },
  { key: "training", label: "Training prices", ...multiple },
  { key: "repairs", label: "Repair bills", ...multiple },
];

export const TEAM_CONTROLS: { key: keyof TeamRatings; label: string }[] = [
  { key: "aero", label: "Aero" },
  { key: "engine", label: "Engine" },
  { key: "reliability", label: "Reliability" },
  { key: "strategist", label: "Strategist" },
  { key: "pitCrew", label: "Pit crew" },
];

export const DRIVER_CONTROLS: { key: keyof DriverRatings; label: string }[] = [
  { key: "pace", label: "Pace" },
  { key: "consistency", label: "Consistency" },
  { key: "tireManagement", label: "Tires" },
  { key: "wetWeather", label: "Wet" },
  { key: "racecraft", label: "Racecraft" },
];

export const teamRatings = ({ car, staff }: Team): TeamRatings => ({
  aero: car.aero,
  engine: car.engine,
  reliability: car.reliability,
  strategist: staff.strategist,
  pitCrew: staff.pitCrew,
});

/** A copy of a list of changes with one more, or one less if it is the game's. */
export function change<T extends object>(
  changes: Partial<T>,
  game: T,
  key: keyof T,
  value: T[keyof T],
): Partial<T> {
  const next = { ...changes, [key]: value };
  if (value === game[key]) delete next[key];
  return next;
}

/** The same for one team or driver in a list of them. */
export function changeIn<T extends object>(
  all: Record<string, Partial<T>>,
  id: string,
  game: T,
  key: keyof T,
  value: T[keyof T],
): Record<string, Partial<T>> {
  const own = change(all[id] ?? {}, game, key, value);
  const next = { ...all, [id]: own };
  if (Object.keys(own).length === 0) delete next[id];
  return next;
}

const RATING = { min: 0, max: 100 };

/** Keeps the numbers that make sense, for settings from storage or a file. */
function clean<T extends object>(
  changes: unknown,
  game: T,
  limits: (key: keyof T) => { min: number; max: number } | undefined,
): Partial<T> {
  if (typeof changes !== "object" || changes === null) return {};
  let result: Partial<T> = {};
  for (const key of Object.keys(game) as (keyof T)[]) {
    const value = (changes as Partial<T>)[key];
    const limit = limits(key);
    if (typeof value !== "number" || !Number.isFinite(value) || !limit) {
      continue;
    }
    const kept = Math.min(limit.max, Math.max(limit.min, value));
    result = change(result, game, key, kept as T[keyof T]);
  }
  return result;
}

export const withUnit = (value: number, unit = ""): string =>
  unit === "$M" ? `$${value}M` : `${value}${unit === "km" ? " " : ""}${unit}`;

/** A setting that can be varied in a sweep, such as "prices.runningCost". */
export type SweepId = `${"tuning" | "circuits" | "prices"}.${string}`;

export interface SweepSetting extends Control<string> {
  id: SweepId;
  game: number;
  apply: (settings: LabSettings, value: number) => LabSettings;
}

/** Every setting with a slider outside the team's own ratings. */
export function sweepSettings(mode: Mode): SweepSetting[] {
  const list = <T extends object>(
    part: "tuning" | "circuits" | "prices",
    controls: Control<keyof T & string>[],
    game: T,
  ): SweepSetting[] =>
    controls.map((control) => ({
      ...control,
      id: `${part}.${control.key}`,
      game: Number(game[control.key]),
      apply: (settings, value) => ({
        ...settings,
        [part]: change(
          settings[part] as Partial<T>,
          game,
          control.key,
          value as T[keyof T & string],
        ),
      }),
    }));
  return [
    ...(mode === "games"
      ? list<Prices>("prices", PRICE_CONTROLS, GAME_PRICES)
      : []),
    ...list<CircuitScale>("circuits", CIRCUIT_CONTROLS, GAME_CIRCUITS),
    ...TUNING_GROUPS.flatMap((g) =>
      list<Tuning>("tuning", g.controls, GAME_TUNING),
    ),
  ];
}

/** The values to try, evenly apart and lowest first. */
export function sweepValues({ from, to, steps }: Sweep, step: number) {
  const values = Array.from({ length: steps }, (_, i) => {
    const value = from + ((to - from) * i) / (steps - 1);
    // Whole numbers stay whole. Others only lose their rounding noise.
    return step >= 1 ? Math.round(value) : Number(value.toFixed(4));
  });
  return [...new Set(values)].sort((a, b) => a - b);
}

/** A sweep around the game's own value, to start from. */
export function usualSweep(mode: Mode, id: string): Sweep | null {
  const setting = sweepSettings(mode).find((s) => s.id === id);
  if (!setting) return null;
  const { game, min, max } = setting;
  return {
    setting: setting.id,
    from: Math.max(min, Number((game / 2).toFixed(4))),
    to: Math.min(max, game * 2),
    steps: 5,
  };
}

export function cleanSweep(raw: unknown, mode: Mode): Sweep | null {
  const { setting, from, to, steps } = (raw ?? {}) as Partial<Sweep>;
  const found = sweepSettings(mode).find((s) => s.id === setting);
  const usual = found && usualSweep(mode, found.id);
  if (!found || !usual) return null;
  const within = (value: unknown, other: number, low: number, high: number) =>
    typeof value === "number" && Number.isFinite(value)
      ? Math.min(high, Math.max(low, value))
      : other;
  return {
    setting: found.id,
    from: within(from, usual.from, found.min, found.max),
    to: within(to, usual.to, found.min, found.max),
    steps: Math.floor(within(steps, usual.steps, 2, MOST_STEPS)),
  };
}

/** Leaves out the changes that do nothing in this kind of run. */
export function settingsFor(mode: Mode, settings: LabSettings): LabSettings {
  const { teams, drivers, player, prices, policy, ...rest } = settings;
  const game = gameSettings();
  return mode === "games"
    ? {
        ...game,
        ...rest,
        player: { ...player, drivers: game.player.drivers },
        prices,
        policy,
      }
    : { ...game, ...rest, teams, drivers, player };
}

const controlFor = <Key extends string>(controls: Control<Key>[], key: Key) =>
  controls.find((c) => c.key === key);

/** Who can drive for the player's team: anyone without a seat elsewhere. */
export const SIGNABLE = DRIVER_POOL;

/** Makes settings safe to run, whatever they come from. */
export function cleanSettings(raw: unknown): LabSettings {
  const from = (raw ?? {}) as Partial<LabSettings>;
  const game = gameSettings();
  const tuningControls = TUNING_GROUPS.flatMap((g) => g.controls);
  const each = <T extends object>(
    all: unknown,
    list: { id: string }[],
    gameOf: (id: string) => T,
  ) => {
    const source = (all ?? {}) as Record<string, unknown>;
    return Object.fromEntries(
      list
        .map(({ id }) => [id, clean(source[id], gameOf(id), () => RATING)])
        .filter(([, changes]) => Object.keys(changes).length > 0),
    ) as Record<string, Partial<T>>;
  };
  const { drivers, plan, pace } = from.player ?? game.player;
  const isSignable = (id: unknown) => SIGNABLE.some((d) => d.id === id);
  const validPair =
    Array.isArray(drivers) &&
    drivers.length === 2 &&
    drivers.every(isSignable) &&
    drivers[0] !== drivers[1];
  return {
    tuning: clean(from.tuning, GAME_TUNING, (key) =>
      controlFor(tuningControls, key),
    ),
    circuits: clean(from.circuits, GAME_CIRCUITS, (key) =>
      controlFor(CIRCUIT_CONTROLS, key),
    ),
    teams: each(from.teams, TEAMS, (id) =>
      teamRatings(TEAMS.find((t) => t.id === id)!),
    ),
    drivers: each(
      from.drivers,
      DRIVERS,
      (id) => DRIVERS.find((d) => d.id === id)!.ratings,
    ),
    player: {
      drivers: validPair ? [drivers[0], drivers[1]] : game.player.drivers,
      plan: ["safe", "balanced", "aggressive"].includes(plan)
        ? plan
        : game.player.plan,
      pace: ["push", "hold", "save"].includes(pace) ? pace : game.player.pace,
    },
    prices: clean(from.prices, GAME_PRICES, (key) =>
      controlFor(PRICE_CONTROLS, key),
    ),
    policy: POLICY_NAMES.find((name) => name === from.policy) ?? game.policy,
  };
}

export function cleanBatch(raw: unknown): Batch {
  const { mode, count, seed, trackId, seasons } = (raw ?? {}) as Partial<Batch>;
  const whole = (value: unknown, min: number, max: number, usual: number) =>
    typeof value === "number" && Number.isFinite(value)
      ? Math.min(max, Math.max(min, Math.floor(value)))
      : usual;
  const kind: Mode = mode === "races" || mode === "games" ? mode : "seasons";
  return {
    mode: kind,
    count: whole(count, 1, MOST[kind], 25),
    seed: whole(seed, 0, LARGEST_SEED, 2026),
    trackId:
      kind === "races" && CALENDAR_2026.some((t) => t.id === trackId)
        ? trackId!
        : null,
    seasons: kind === "games" ? whole(seasons, 1, MOST_SEASONS, 5) : 1,
  };
}

/** The same races, so that two runs differ only in their settings. */
export const sameBatch = (a: Batch, b: Batch): boolean =>
  a.mode === b.mode &&
  a.count === b.count &&
  a.seed === b.seed &&
  a.trackId === b.trackId &&
  a.seasons === b.seasons;

/** Every difference from the game, in words. */
export function describeChanges(settings: LabSettings): string[] {
  const { tuning, circuits, teams, drivers, player, prices, policy } = settings;
  const controls = <T extends object>(
    list: { key: keyof T; label: string; unit?: string }[],
    changes: Partial<T>,
    game: T,
    of = "",
  ) =>
    list
      .filter(({ key }) => changes[key] !== undefined)
      .map(({ key, label, unit = "" }) => {
        const name = of ? `${of} ${label.toLowerCase()}` : label;
        return `${name}: ${withUnit(changes[key] as number, unit)} (was ${withUnit(game[key] as number, unit)})`;
      });
  const usual = gameSettings().player;
  const nameOf = (id: string) => DRIVERS.find((d) => d.id === id)!.name;
  return [
    ...(player.drivers.join() === usual.drivers.join()
      ? []
      : [`Drivers: ${player.drivers.map(nameOf).join(" and ")}`]),
    ...(player.plan === usual.plan ? [] : [`Race plan: ${player.plan}`]),
    ...(player.pace === usual.pace ? [] : [`Pace: ${player.pace}`]),
    ...(policy === gameSettings().policy ? [] : [`Spending: ${policy}`]),
    ...controls(PRICE_CONTROLS, prices, GAME_PRICES),
    ...controls(CIRCUIT_CONTROLS, circuits, GAME_CIRCUITS),
    ...TUNING_GROUPS.flatMap((g) => controls(g.controls, tuning, GAME_TUNING)),
    ...TEAMS.flatMap((t) =>
      controls(TEAM_CONTROLS, teams[t.id] ?? {}, teamRatings(t), t.name),
    ),
    ...DRIVERS.flatMap((d) =>
      controls(DRIVER_CONTROLS, drivers[d.id] ?? {}, d.ratings, d.name),
    ),
  ];
}

/** The grid and calendar that a run uses, with every change made. */
export function buildWorld(settings: LabSettings): {
  teams: Team[];
  drivers: Driver[];
  calendar: Track[];
} {
  const scale = { ...GAME_CIRCUITS, ...settings.circuits };
  const chance = (value: number, by: number) => Math.min(1, value * by);
  return {
    teams: TEAMS.map((team) => {
      const r = { ...teamRatings(team), ...settings.teams[team.id] };
      return {
        ...team,
        car: { aero: r.aero, engine: r.engine, reliability: r.reliability },
        staff: {
          ...team.staff,
          strategist: r.strategist,
          pitCrew: r.pitCrew,
        },
        driverIds:
          team.id === PLAYER_ID ? settings.player.drivers : team.driverIds,
      };
    }),
    drivers: DRIVERS.map((driver) => ({
      ...driver,
      ratings: { ...driver.ratings, ...settings.drivers[driver.id] },
    })),
    calendar: CALENDAR_2026.map((track) => ({
      ...track,
      rainChance: chance(track.rainChance, scale.rainChance),
      safetyCarChance: chance(track.safetyCarChance, scale.safetyCarChance),
      overtaking: chance(track.overtaking, scale.overtaking),
      tireWear: track.tireWear * scale.tireWear,
      pitLoss: track.pitLoss * scale.pitLoss,
    })),
  };
}
