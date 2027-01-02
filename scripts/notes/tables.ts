// What the notes in docs/game-notes can show from the game's own code: the
// values that {{= expressions}} can use, and the tables.
import * as eco from "../../src/data/economy.ts";
import * as parts from "../../src/data/car-parts.ts";
import * as fac from "../../src/data/facilities.ts";
import * as mor from "../../src/data/morale.ts";
import * as staff from "../../src/data/staff.ts";
import * as train from "../../src/data/training.ts";
import * as form from "../../src/data/driver-form.ts";
import * as rescue from "../../src/data/rescue.ts";
import * as winter from "../../src/data/winter.ts";
import * as ev from "../../src/data/events.ts";
import * as spon from "../../src/data/sponsors.ts";
import * as tracks from "../../src/data/tracks.ts";
import * as teams from "../../src/data/teams.ts";
import * as drivers from "../../src/data/drivers.ts";
import * as tires from "../../src/sim/tires.ts";
import * as pace from "../../src/sim/race-pace.ts";
import * as weather from "../../src/sim/weather.ts";
import * as race from "../../src/sim/race.ts";
import * as rules from "../../src/sim/rules.ts";
import * as traffic from "../../src/sim/traffic.ts";
import * as repairs from "../../src/sim/repairs.ts";
import * as fc from "../../src/sim/forecast.ts";
import * as saves from "../../src/game/save-upgrades.ts";
import * as gparts from "../../src/game/car-parts.ts";
import * as gstaff from "../../src/game/staff.ts";
import * as offers from "../../src/game/offers.ts";
import * as opening from "../../src/game/opening.ts";
import * as events from "../../src/game/event-list.ts";
import * as auto from "../../src/game/autoplay.ts";
import * as gfac from "../../src/game/facilities.ts";
import * as mood from "../../src/game/mood.ts";
import { GAME_TUNING } from "../../src/sim/tuning.ts";
import type {
  Driver,
  DriverRatings,
  EventEffects,
} from "../../src/sim/types.ts";

const CALENDAR = tracks.CALENDAR_2026;

const M = (n: number): string => {
  const millions = Math.round((n / 1e6) * 1000) / 1000;
  return Math.abs(millions) >= 1
    ? `$${millions}M`
    : `$${Math.round(n / 1000)}K`;
};
const P = (n: number, digits = 0) => `${(n * 100).toFixed(digits)}%`;
const F = (n: number, digits = 2) => String(Number(n.toFixed(digits)));
const S = (n: number, digits = 2) =>
  (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(Number(n.toFixed(digits)));
const track = (id: string) => CALENDAR.find((t) => t.id === id)!;

/** A basic car with a driver and engineer who are nothing special. */
const plain = (ratings: Partial<DriverRatings> = {}) => ({
  teamId: "plain",
  strategist: 60,
  pitCrew: 60,
  car: { aero: 62, engine: 85, reliability: 73 },
  raceEngineer: 60,
  morale: 60,
  driver: {
    ...drivers.DRIVER_POOL[0],
    ratings: {
      pace: 80,
      consistency: 80,
      tireManagement: 80,
      wetWeather: 80,
      racecraft: 80,
      feedback: 80,
      ...ratings,
    },
  },
});

/** Every name that an expression in a note can use. */
export const scope = {
  eco,
  parts,
  fac,
  mor,
  staff,
  train,
  form,
  rescue,
  winter,
  ev,
  spon,
  tracks,
  teams,
  drivers,
  tires,
  pace,
  weather,
  race,
  rules,
  traffic,
  repairs,
  fc,
  saves,
  gparts,
  gstaff,
  offers,
  opening,
  events,
  auto,
  gfac,
  mood,
  tun: GAME_TUNING,
  cal: CALENDAR,
  /** Money, such as $1.5M. */
  M,
  /** A share as a percentage. */
  P,
  /** A number without needless zeros. */
  F,
  /** A number with its sign. */
  S,
  track,
  plain,
};

type Cell = string | number;
const table = (head: string[], rows: Cell[][]) =>
  [head, head.map(() => "---"), ...rows]
    .map((r) => `| ${r.join(" | ")} |`)
    .join("\n");

// Messages in the inbox

const GROUPS = {
  raceTeam: "race team",
  pitCrew: "pit crew",
  development: "workshop",
  office: "office",
};

function effectsOf(e: EventEffects): string {
  const list: string[] = [];
  if (e.money) list.push(e.money < 0 ? `−${M(-e.money)}` : M(e.money));
  if (e.research) list.push(`${S(e.research)} research`);
  if (e.reputation) list.push(`${S(e.reputation)} reputation`);
  for (const [group, by] of Object.entries(e.mood ?? {})) {
    list.push(`${GROUPS[group as keyof typeof GROUPS]} mood ${S(by)}`);
  }
  const moods = new Set(Object.values(e.drivers ?? {}).map((by) => S(by)));
  if (moods.size) list.push(`driver mood ${[...moods].join(" and ")}`);
  if (e.delay) list.push(`parts ${e.delay} race late`);
  if (e.staff?.skill) {
    list.push(
      `${e.staff.role === "pit-crew" ? "crew" : "their"} skill ${S(e.staff.skill)}`,
    );
  }
  if (e.staff?.wage) list.push(`wage ×${e.staff.wage}`);
  if (e.staff?.leaves) list.push("they leave, a stand-in takes over");
  return list.join(", ") || "nothing";
}

/** When each event fits, in words. The code for this cannot be read out. */
const WHEN: Record<string, string> = {
  "unhappy-driver": "A driver’s mood is under 48",
  "crew-member-quits": "Pit crew mood under 40, and the crew is not loyal",
  "rival-offer":
    "A strategist or engineer of 68 or better (58 if the race team is unhappy) who is not loyal",
  "failed-part": "A part failed in this race",
  "botched-stop": "The crew botched a stop in this race",
  "sponsor-complaint": "A sponsor paid in the last three races without a bonus",
  celebration: "A car finished 6 or more places better than expected",
  "teammates-fall-out": "Both cars finished within 3 places of each other",
  "charity-day": "Always",
  "leaked-photo": "A part is being built",
  "used-machine": "Always",
  flu: "A part is being built",
  documentary: "Always",
  "office-heating": "Always",
  "young-fan": "Always",
};

function whenOf(id: string): string {
  if (!WHEN[id])
    throw new Error(`say in WHEN (scripts/notes/tables.ts) when ${id} fits`);
  return WHEN[id];
}

/** The events are written for the made-up team below. The notes are not. */
const anonymous = (text: string) =>
  text
    .replace(/^Yuki Tsunoda wants/, "A driver wants")
    .replace(
      /^Mercedes calls your strategist/,
      "A rival calls one of your people",
    )
    .replace(/^X is not/, "A sponsor is not")
    .replace("the floor", "a part")
    .replace("Yuki Tsunoda", "the one ahead")
    .replace("Zhou Guanyu", "the one behind");

/** Every event, as written for a made-up team in which all of them fit. */
function fittingEvents() {
  const person = (name: string) => ({
    name,
    trait: "none",
    wage: 1,
    experience: 0,
  });
  const save = {
    season: 2026,
    racesCompleted: 5,
    playerTeamId: "player",
    teams: [
      ...teams.RIVAL_TEAMS,
      {
        ...teams.SAMPLE_PLAYER_TEAM,
        staff: { strategist: 75, raceEngineers: [75, 75], pitCrew: 60 },
      },
    ],
    drivers: [...drivers.RACE_DRIVERS, ...drivers.DRIVER_POOL],
    people: {
      strategist: person("A"),
      "engineer-1": person("B"),
      "engineer-2": person("C"),
      "pit-crew": person("the crew"),
    },
    morale: {
      drivers: { tsu: 30, zho: 60 },
      raceTeam: 60,
      pitCrew: 30,
      development: 60,
      office: 60,
    },
    sponsors: [{ sponsor: "X" }],
    partBuilds: [{}],
    technicalDirector: { name: "TD" },
    races: [1, 2, 3].map(() => ({ money: [{ label: "X", amount: 1 }] })),
  };
  const view = {
    save,
    own: [
      { driverId: "tsu", position: 10, retired: null },
      { driverId: "zho", position: 12, retired: null },
    ],
    race: {
      research: { expected: 22 },
      partResults: [{ part: "floor", gain: 0 }],
      moraleChanges: [
        { group: "pitCrew", reasons: [{ reason: "Botched a stop" }] },
      ],
    },
    rng: () => 0,
  } as unknown as events.EventView;
  return events.EVENTS.map((event) => {
    const written = event.write(view);
    if (!written)
      throw new Error(
        `${event.id} does not fit the made-up team in scripts/notes/tables.ts`,
      );
    return { ...event, written };
  });
}

// Drivers

const DRIVER_HEAD = (second: string) => [
  "Driver",
  second,
  "Born",
  "Pace",
  "Consistency",
  "Tires",
  "Wet",
  "Racecraft",
  "Feedback",
  "Overall",
  "Potential",
];
const driverRow = (
  { name, birthYear, ratings: r, potential }: Driver,
  second: string,
): Cell[] => {
  const all = [
    r.pace,
    r.consistency,
    r.tireManagement,
    r.wetWeather,
    r.racecraft,
    r.feedback,
  ];
  return [
    name,
    second,
    birthYear,
    ...all,
    F(all.reduce((a, b) => a + b) / all.length, 1),
    potential,
  ];
};
const typeName = (id: string) =>
  eco.DRIVER_TYPES[eco.DRIVER_POOL_TYPES[id]].label;
const teamOf = (id: string) =>
  teams.RIVAL_TEAMS.find((t) => t.driverIds.includes(id))?.name ?? "";
const ages = (list: readonly { upTo: number }[]) =>
  list.map(({ upTo }, i) =>
    upTo === Infinity ? `${list[i - 1].upTo + 1} and up` : `up to ${upTo}`,
  );

/** What {{table:name}} can show. */
export const TABLES: Record<string, () => string> = {
  tracks: () =>
    table(
      [
        "Round",
        "Race",
        "Laps",
        "Base lap (s)",
        "Pit loss (s)",
        "Aero weight",
        "Overtaking",
        "Tire wear",
        "Rain",
        "Safety car factor",
      ],
      CALENDAR.map((t, i) => [
        i + 1,
        t.grandPrix,
        t.laps,
        t.baseLap,
        t.pitLoss,
        t.aeroWeight,
        t.overtaking,
        t.tireWear,
        P(t.rainChance),
        t.safetyCarChance,
      ]),
    ),
  teams: () =>
    table(
      [
        "Team",
        "Engine from",
        "Aero",
        "Engine",
        "Reliability",
        "Strategist",
        "Engineers",
        "Pit crew",
      ],
      teams.RIVAL_TEAMS.map((t) => [
        t.name,
        t.engineSupplier,
        t.car.aero,
        t.car.engine,
        t.car.reliability,
        t.staff.strategist,
        t.staff.raceEngineers.join(" and "),
        t.staff.pitCrew,
      ]),
    ),
  racers: () =>
    table(
      DRIVER_HEAD("Team"),
      drivers.RACE_DRIVERS.map((d) => driverRow(d, teamOf(d.id))),
    ),
  pool: () =>
    table(
      DRIVER_HEAD("Type"),
      drivers.DRIVER_POOL.map((d) => driverRow(d, typeName(d.id))),
    ),
  parts: () =>
    table(
      ["Part", "Raises", "Gain", "Cost", "Research", "Races", "Risk"],
      parts.CAR_PARTS.map((p) => [
        p.name,
        p.raises,
        p.gain,
        M(p.cost),
        p.research,
        p.races,
        P(p.risk),
      ]),
    ),
  engines: () =>
    table(
      ["Supplier", "Cost", "Engine", "Reliability"],
      eco.ENGINE_OFFERS.map((e) => [
        e.supplier,
        M(e.cost),
        e.engine,
        e.reliability,
      ]),
    ),
  prizes: () => {
    const p = eco.PRIZE_MONEY;
    return table(
      ["Place", "Prize", "Place ", "Prize "],
      Array.from({ length: 12 }, (_, i) => [
        i + 1,
        M(p[i]),
        i + 13,
        M(p[i + 12]),
      ]),
    );
  },
  payout: () =>
    table(
      ["Place", "Payout"],
      winter.PLACE_MONEY.map((m, i) => [i + 1, M(m)]),
    ),
  facilities: () =>
    table(
      [
        "Facility",
        "Level",
        "Name",
        "Cost",
        "Research",
        "Races to build",
        "Upkeep per race",
      ],
      fac.FACILITY_LIST.flatMap((f) =>
        f.cost.map((c, i) => [
          f.name,
          i + 1,
          f.levels[i + 1].name,
          M(c),
          fac.RESEARCH_COST[i],
          fac.BUILD_RACES[i],
          M(f.upkeep * (i + 1)),
        ]),
      ),
    ),
  sponsors: () =>
    table(
      [
        "Place",
        "Style",
        "Pay per race",
        "Bonus",
        "Longest deal",
        "Most of the season",
        "Target finish",
        "Finishes needed per race",
      ],
      Object.entries(spon.SPONSOR_STYLES).flatMap(([slot, list]) =>
        list.map((s) => [
          slot,
          s.style,
          M(
            (slot === "primary"
              ? spon.PRIMARY_SPONSOR_PAY
              : spon.SECONDARY_SPONSOR_PAY) * s.pay,
          ),
          P(s.bonus),
          `${s.length} races`,
          P(s.share),
          s.position === spon.ANY_FINISH ? "any finish" : `top ${s.position}`,
          s.rate,
        ]),
      ),
    ),
  driverTypes: () =>
    table(
      ["Type", "Good", "Bad", "Salary for a season", "Seasons"],
      Object.values(eco.DRIVER_TYPES).map((t) => [
        t.label,
        t.strength,
        t.drawback,
        t.salary[0] < 0
          ? `pays you ${M(-t.salary[1])} to ${M(-t.salary[0])}`
          : `${M(t.salary[0])} to ${M(t.salary[1])}`,
        t.seasons,
      ]),
    ),
  learning: () =>
    table(
      ["Age this season", "Gains ×", "Losses ×"],
      ages(form.LEARNING).map((age, i) => [
        age,
        form.LEARNING[i].gains,
        form.LEARNING[i].losses,
      ]),
    ),
  aging: () =>
    table(
      ["Age next season", "Points per rating"],
      ages(winter.AGING).map((age, i) => [age, S(winter.AGING[i].by)]),
    ),
  traits: () =>
    table(
      ["Trait", "What it does"],
      Object.values(staff.TRAITS).map((t) => [t.label, t.text]),
    ),
  wages: () =>
    table(
      ["Job", ...[50, 60, 70, 80, 90].map((s) => `Skill ${s}`)],
      staff.ROLE_LIST.map((r) => [
        staff.STAFF_ROLES[r].name,
        ...[50, 60, 70, 80, 90].map((s) => M(gstaff.usualWage(r, s))),
      ]),
    ),
  stints: () =>
    table(
      ["Track", "Soft", "Medium", "Hard"],
      CALENDAR.map((t) => [
        t.grandPrix,
        ...(["soft", "medium", "hard"] as const).map(
          (c) => `${Math.floor(1 / tires.wearPerLap(c, t, plain()))} laps`,
        ),
      ]),
    ),
  passing: () =>
    table(
      [
        "Track",
        "0.25 s quicker",
        "0.5 s quicker",
        "1 s quicker",
        "2 s quicker",
      ],
      ["monaco", "hungary", "japan", "spain", "china", "italy"].map((id) => [
        track(id).grandPrix,
        ...[0.25, 0.5, 1, 2].map((a) => P(pace.passChance(track(id), a))),
      ]),
    ),
  events: () =>
    fittingEvents()
      .map(({ id, weight, written }) => {
        const answers = written.choices.map((choice, i, all) => [
          anonymous(choice.label) +
            (i === all.length - 1 ? " (if you do not answer)" : ""),
          effectsOf(choice.effects),
          choice.risk
            ? `${P(choice.risk.chance)}: ${effectsOf(choice.risk.effects)}`
            : "",
        ]);
        return `### ${anonymous(written.title)}\n*${whenOf(id)}. Weight ${weight}.*\n\n${table(["Answer", "What it does", "What can go wrong"], answers)}`;
      })
      .join("\n\n"),
  tuning: () =>
    table(
      ["Name", "Value"],
      Object.entries(GAME_TUNING).map(([k, v]) => [`\`${k}\``, v]),
    ),
};
