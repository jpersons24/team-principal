import { DRIVERS, TEAMS, type Batch } from "./settings.ts";
import { METRICS, type Summary, type Tally } from "./stats.ts";

type Cell = string | number;

const cell = (value: Cell): string => {
  if (typeof value === "number") return String(Number(value.toFixed(4)));
  // A formula in a name must stay text when a spreadsheet opens the file.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

const TALLY_HEAD = [
  "starts",
  "average finish",
  "average grid",
  "points",
  "wins",
  "podiums",
  "retirements",
  "titles",
  "average championship place",
];

/** Everything about a run in one file, for a spreadsheet. */
export function toCsv(
  name: string,
  batch: Batch,
  changes: string[],
  { metrics, teams, drivers, races, samples }: Summary,
): string {
  const tallyRow = (title: string, t: Tally): Cell[] => [
    title,
    t.starts,
    t.places / t.starts,
    t.grid / t.starts,
    t.points,
    t.wins,
    t.podiums,
    t.retirements,
    t.titles,
    batch.mode === "seasons" ? t.standing / samples : "",
  ];
  const table = (list: { id: string; name: string }[], of: typeof teams) =>
    list
      .filter(({ id }) => of[id])
      .sort((a, b) => of[b.id].points - of[a.id].points)
      .map((x) => tallyRow(x.name, of[x.id]));
  const rows: Cell[][] = [
    ["run", name],
    ["races", races],
    ["seasons", batch.mode === "seasons" ? samples : ""],
    ["seed", batch.seed],
    ["circuit", batch.trackId ?? "all"],
    ...changes.map((text): Cell[] => ["changed", text]),
    [],
    ["measure", "average", "standard deviation", "samples"],
    ...METRICS.flatMap(({ id, label }): Cell[][] => {
      const m = metrics[id];
      return m ? [[label, m.mean, m.spread, m.samples]] : [];
    }),
    [],
    ["team", ...TALLY_HEAD],
    ...table(TEAMS, teams),
    [],
    ["driver", ...TALLY_HEAD],
    ...table(DRIVERS, drivers),
  ];
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
