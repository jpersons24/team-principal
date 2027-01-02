import { TOP_UP } from "../data/rescue.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import type { CompletedRace, ResultRow, SaveGame } from "../sim/types.ts";
import { formatMoney } from "./money.ts";
import { championship, total } from "./settle.ts";
import { engineOffers, leftForNextSeason } from "./winter.ts";

// The story of a team's last season, told like the credits of a film. Every
// line comes from what happened, so the same save always gets the same ones.

/** One block of the credits: a small heading with names or facts below it. */
export interface Credit {
  role: string;
  lines: string[];
  /** A dry remark under it all. */
  aside?: string;
}

export interface SeasonWrap {
  title: string;
  tagline: string;
  credits: Credit[];
}

const count = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

const place = (n: number) => {
  const end = n % 100 > 10 && n % 100 < 14 ? 0 : n % 10;
  return `${n}${["th", "st", "nd", "rd"][end] ?? "th"}`;
};

const grandPrix = ({ trackId }: CompletedRace) =>
  CALENDAR_2026.find((t) => t.id === trackId)!.grandPrix;

function tagline(points: number, wins: number, races: number): string {
  if (wins > 0) return `A heist film in ${races} parts`;
  if (points >= 50) return `A feel-good film in ${races} parts, until the bill`;
  if (points > 0) return `An underdog story in ${races} parts`;
  return `A slow-motion comedy in ${races} parts`;
}

interface Day {
  race: CompletedRace;
  own: ResultRow[];
}

function bestDay(days: Day[], nameOf: (id: string) => string): Credit | null {
  const finishes = days.flatMap(({ race, own }) =>
    own.filter((row) => !row.retired).map((row) => ({ race, row })),
  );
  if (finishes.length === 0) return null;
  const { race, row } = finishes.reduce((best, now) =>
    now.row.position < best.row.position ? now : best,
  );
  const gained = row.grid - row.position;
  return {
    role: "Best day",
    lines: [`${nameOf(row.driverId)}, ${place(row.position)}`, grandPrix(race)],
    aside:
      row.position === 1
        ? "The trophy is real. We checked."
        : row.position <= 3
          ? "The champagne was the free kind."
          : gained >= 5
            ? `Up ${gained} places from the grid. Nobody can explain it.`
            : row.points > 0
              ? "Points! Someone had the page framed."
              : "No points, but a very good mood on the flight home.",
  };
}

function worstDay(days: Day[], nameOf: (id: string) => string): Credit | null {
  if (days.length === 0) return null;
  const badness = ({ own }: Day) =>
    own.reduce((sum, row) => sum + (row.retired ? 100 : row.position), 0);
  const { race, own } = days.reduce((worst, day) =>
    badness(day) > badness(worst) ? day : worst,
  );
  const out = own.filter((row) => row.retired).length;
  return {
    role: "Worst day",
    lines: [
      grandPrix(race),
      ...own.map((row) =>
        row.retired
          ? `${nameOf(row.driverId)}: ${row.retired.toLowerCase()}, lap ${row.lapsCompleted + 1}`
          : `${nameOf(row.driverId)}: ${place(row.position)}`,
      ),
    ],
    aside:
      out === 2
        ? "Everyone was home in time for dinner."
        : out === 1
          ? "The other car felt lonely."
          : "Both cars finished. That was the good news.",
  };
}

/** What the money went on. Each figure is worked out from the save. */
function spending(save: SaveGame): [string, number][] {
  const lines = save.races.flatMap((race) => race.money);
  const spent = (label: string) =>
    -total(lines.filter((line) => line.label === label));
  const team = save.teams.find((t) => t.id === save.playerTeamId)!;
  const engine = engineOffers(save.seed, save.season).find(
    (offer) => offer.supplier === team.engineSupplier,
  );
  const drivers = Object.values(save.driverContracts).reduce(
    (sum, { salary }) => sum + salary,
    0,
  );
  // Whatever left the bank between two races went on the team itself. The
  // save does not say what was spent before the first one.
  const balances = save.races.map((race) => race.balance);
  const between = save.races.reduce((sum, race, i) => {
    if (i === 0) return sum;
    const before = race.balance - total(race.money);
    return sum + Math.max(0, balances[i - 1] - before);
  }, 0);
  const all: [string, number][] = [
    ["Going racing", spent("Running costs")],
    [`${team.engineSupplier} engines`, engine?.cost ?? 0],
    ["Parts, people and buildings", between],
    ["Wages", spent("Staff wages")],
    ["Drivers", drivers],
    [save.technicalDirector.name, save.technicalDirector.salary],
    ["Repairs", spent("Repairs")],
    ["Keeping the lights on", spent("Facilities")],
  ];
  return all.filter(([, amount]) => amount > 0).sort((a, b) => b[1] - a[1]);
}

/** Tells the season that just ended. Made for a team that is over. */
export function seasonWrap(save: SaveGame): SeasonWrap {
  const team = save.teams.find((t) => t.id === save.playerTeamId)!;
  const names = new Map(save.drivers.map((d) => [d.id, d.name]));
  const nameOf = (id: string) => names.get(id) ?? id;
  const table = championship(save);
  const row = table.teams[table.place - 1];
  const days: Day[] = save.races.map((race) => ({
    race,
    own: race.results.filter((r) => r.teamId === save.playerTeamId),
  }));
  const own = days.flatMap((day) => day.own);
  const out = own.filter((r) => r.retired).length;
  const stops = own.reduce((sum, r) => sum + r.stops, 0);
  const laps = own.reduce((sum, r) => sum + r.lapsCompleted, 0);
  const prizes = total(
    save.races.flatMap(({ money }) =>
      money.filter((line) => line.label === "Prize money"),
    ),
  );
  // Contracts that ran out are no longer in the save, but their pay is.
  const sponsors = new Set(
    save.races.flatMap(({ money }) =>
      money
        .filter(
          ({ label, amount }) =>
            amount > 0 && label !== "Prize money" && label !== TOP_UP,
        )
        .map(({ label }) => label.replace(/ bonus$/, "")),
    ),
  );
  const [most] = spending(save);
  const short = Math.max(0, -leftForNextSeason(save));
  const seasons = save.history.length + 1;

  const credits: (Credit | null)[] = [
    {
      role: "Starring",
      lines: team.driverIds.map((id) => {
        const at = table.drivers.findIndex((d) => d.id === id);
        return `${nameOf(id)}, ${place(at + 1)} with ${count(table.drivers[at].points, "point")}`;
      }),
    },
    {
      role: "The car by",
      lines: [save.technicalDirector.name, `${team.engineSupplier} engines`],
    },
    bestDay(days, nameOf),
    worstDay(days, nameOf),
    {
      role: "Stunts",
      lines: [
        out === 0 ? "No retirements all season" : count(out, "retirement"),
      ],
      aside:
        out === 0
          ? "The stunt team would like to be paid anyway."
          : out >= 12
            ? "All performed by trained professionals. Mostly on purpose."
            : "Do not try this at home.",
    },
    {
      role: "On the road",
      lines: [count(laps, "racing lap"), count(stops, "pit stop")],
      aside: "And one wheel nut that was never found.",
    },
    sponsors.size > 0
      ? {
          role: "Produced by",
          lines: [...sponsors],
          aside: "Who would like their stickers back.",
        }
      : null,
    {
      role: "Where the money went",
      lines: spending(save)
        .slice(0, 4)
        .map(([label, amount]) => `${label}: ${formatMoney(amount)}`),
      aside:
        most && prizes < most[1]
          ? `Prize money brought in ${formatMoney(prizes)}. You may see the problem.`
          : `Prize money brought in ${formatMoney(prizes)}. It nearly worked.`,
    },
    save.rescue
      ? {
          role: "Additional funding",
          lines: [save.rescue.investor],
          aside: `Who got ${formatMoney(save.rescue.owed)} back, and a seat at the premiere.`,
        }
      : null,
    seasons > 1
      ? {
          role: "Previously",
          lines: save.history.map(
            (past) =>
              `${past.season}: ${place(past.place)} with ${count(past.points, "point")}`,
          ),
        }
      : null,
    {
      role: "Final standing",
      lines: [
        `${place(table.place)} of ${table.teams.length} teams, with ${count(row.points, "point")}`,
      ],
    },
    short > 0
      ? {
          role: `The ${save.season + 1} sequel`,
          lines: [`Canceled, ${formatMoney(short)} short`],
          aside:
            "No drivers were harmed in the making of this season. The bank was.",
        }
      : null,
  ];
  return {
    title: team.name,
    tagline: tagline(row.points, row.wins, save.races.length),
    credits: credits.filter((credit) => credit !== null),
  };
}
