import { useState } from "react";
import type { LabRun } from "@/db/local-lab";
import { toCsv } from "@/lab/csv";
import {
  describeChanges,
  DRIVERS,
  PLAYER_ID,
  sameBatch,
  TEAMS,
  type Batch,
} from "@/lab/settings";
import {
  compareMeasures,
  comparePairs,
  METRICS,
  type Difference,
  type Metric,
  type Sample,
  type Summary,
  type Tally,
} from "@/lab/stats";
import { MILLION } from "@/data/economy";
import { formatMoney } from "@/game/money";
import { FinishesChart } from "./finishes-chart";
import { LineChart } from "./line-chart";
import { MoneyTables } from "./money-tables";
import styles from "./lab.module.css";

/** The metrics of every sample, for the runs made since the page opened. */
export type KeptSamples = Record<string, Sample["metrics"][]>;

interface ResultsProps {
  run: LabRun;
  other: LabRun | null;
  runs: LabRun[];
  kept: KeptSamples;
  onCompare: (id: string | null) => void;
}

export const digits = (value: number) => {
  const size = Math.abs(value);
  return value.toFixed(size >= 100 ? 0 : size >= 10 ? 1 : 2);
};
const signed = (value: number, show = digits) => {
  const text = show(Math.abs(value));
  if (Number(text) === 0) return text;
  return `${value > 0 ? "+" : "−"}${text}`;
};

/** Such as "25 seasons" or "1 game of 5 seasons". */
export function sizeOf({ mode, count, seasons }: Batch): string {
  const noun = count === 1 ? mode.slice(0, -1) : mode;
  const length = `of ${seasons} ${seasons === 1 ? "season" : "seasons"}`;
  return `${count.toLocaleString("en-US")} ${noun}${mode === "games" ? ` ${length}` : ""}`;
}

function Change({
  difference: { by, margin, clear },
  percent,
}: {
  difference: Difference;
  percent: boolean;
}) {
  const show = (value: number) =>
    percent ? (value * 100).toFixed(1) : digits(value);
  const unit = percent ? " pts" : "";
  return (
    <>
      <td>
        {by === 0 ? "0" : signed(by, show)}
        {margin !== null && by !== 0 && (
          <span className={styles.margin}>
            {" "}
            ± {show(margin)}
            {unit}
          </span>
        )}
      </td>
      <td className={styles.verdict} data-clear={clear || undefined}>
        {margin === null
          ? "Too few to tell"
          : by === 0 && margin === 0
            ? "The same"
            : clear
              ? "Real change"
              : "Could be luck"}
      </td>
    </>
  );
}

function Measures({
  run,
  other,
  kept,
}: Omit<ResultsProps, "onCompare" | "runs">) {
  const a = kept[run.id];
  const b = other && kept[other.id];
  const paired = other && a && b && sameBatch(run.batch, other.batch);
  const rows = (group: Metric["group"]) =>
    METRICS.filter((m) => m.group === group).flatMap((metric) => {
      const { id, label } = metric;
      const percent = "percent" in metric;
      const now = run.summary.metrics[id];
      const before = other?.summary.metrics[id];
      if (!now) return [];
      const show = (value: number) =>
        percent ? `${(value * 100).toFixed(1)}%` : digits(value);
      return (
        <tr key={id}>
          <th scope="row">{label}</th>
          <td>
            <b>{show(now.mean)}</b>
          </td>
          {other && (
            <>
              <td>{before ? show(before.mean) : "–"}</td>
              {before ? (
                <Change
                  percent={percent}
                  difference={
                    paired
                      ? comparePairs(a, b, id)
                      : compareMeasures(now, before)
                  }
                />
              ) : (
                <td colSpan={2}>–</td>
              )}
            </>
          )}
        </tr>
      );
    });

  return (
    <div className={styles.scroll}>
      <table className={styles.table}>
        <caption className={styles.hidden}>Averages of this run</caption>
        <thead>
          <tr>
            <th scope="col">Average</th>
            <th scope="col">This run</th>
            {other && (
              <>
                <th scope="col">Compared with</th>
                <th scope="col">Change</th>
                <th scope="col">Verdict</th>
              </>
            )}
          </tr>
        </thead>
        {run.batch.mode === "games" && <tbody>{rows("money")}</tbody>}
        <tbody>{rows("team")}</tbody>
        <tbody>{rows("race")}</tbody>
      </table>
    </div>
  );
}

function Tallies({
  kind,
  run,
  other,
}: {
  kind: "teams" | "drivers";
  run: LabRun;
  other: LabRun | null;
}) {
  const seasons = run.summary.seasons > 0;
  const all = run.summary[kind];
  const before = other?.batch.mode === run.batch.mode ? other.summary : null;
  /** Points per season or per race. */
  const points = (t: Tally, { seasons, samples }: Summary) =>
    t.points / (seasons || samples);
  const list = (kind === "teams" ? TEAMS : DRIVERS)
    .filter(({ id }) => all[id])
    .sort((a, b) => all[b.id].points - all[a.id].points);

  return (
    <div className={styles.scroll}>
      <table className={styles.table}>
        <caption className={styles.hidden}>
          Results of all {kind} in this run
        </caption>
        <thead>
          <tr>
            <th scope="col">{kind === "teams" ? "Team" : "Driver"}</th>
            <th scope="col">Points per {seasons ? "season" : "race"}</th>
            {before && <th scope="col">Change</th>}
            <th scope="col">Average finish</th>
            {before && <th scope="col">Change</th>}
            <th scope="col">Wins</th>
            <th scope="col">Podiums</th>
            <th scope="col">Retired</th>
            {seasons && <th scope="col">Titles</th>}
            {seasons && <th scope="col">Average standing</th>}
          </tr>
        </thead>
        <tbody>
          {list.map(({ id, name }) => {
            const t = all[id];
            const old = before?.[kind][id];
            const now = points(t, run.summary);
            return (
              <tr key={id} data-own={id === PLAYER_ID || undefined}>
                <th scope="row">{name}</th>
                <td>
                  <b>{digits(now)}</b>
                </td>
                {before && (
                  <td>{old ? signed(now - points(old, before)) : "New"}</td>
                )}
                <td>{digits(t.places / t.starts)}</td>
                {before && (
                  <td>
                    {old
                      ? signed(t.places / t.starts - old.places / old.starts)
                      : "New"}
                  </td>
                )}
                <td>{t.wins}</td>
                <td>{t.podiums}</td>
                <td>{((t.retirements / t.starts) * 100).toFixed(1)}%</td>
                {seasons && <td>{t.titles}</td>}
                {seasons && <td>{digits(t.standing / run.summary.seasons)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function download(run: LabRun): void {
  const text = toCsv(
    run.name,
    run.batch,
    describeChanges(run.settings),
    run.summary,
  );
  // The mark at the start tells Excel that names have accents.
  const url = URL.createObjectURL(
    new Blob(["\ufeff", text], { type: "text/csv" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${run.name.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60) || "run"}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function Results({ run, other, runs, kept, onCompare }: ResultsProps) {
  const [teamId, setTeamId] = useState(PLAYER_ID);
  const [kind, setKind] = useState<"teams" | "drivers">("teams");
  const changes = describeChanges(run.settings);
  const team = TEAMS.find((t) => t.id === teamId)!;
  const { races, bySeason } = run.summary;

  return (
    <section aria-labelledby="run-name" className={styles.results}>
      <header>
        <h2 id="run-name">{run.name}</h2>
        <p className={styles.note}>
          {run.batch.mode !== "races" && `${sizeOf(run.batch)}, `}
          {races.toLocaleString("en-US")} {races === 1 ? "race" : "races"}, seed{" "}
          {run.batch.seed}, in {run.seconds.toFixed(1)} s
        </p>
        {changes.length > 0 && (
          <ul className={styles.changes}>
            {changes.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        )}
      </header>

      <div className={styles.filters}>
        <label>
          Compare with
          <select
            value={other?.id ?? ""}
            onChange={(event) => onCompare(event.target.value || null)}
          >
            <option value="">Nothing</option>
            {runs
              .filter((r) => r.id !== run.id)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({sizeOf(r.batch)})
                </option>
              ))}
          </select>
        </label>
        <label>
          Team in the chart
          <select
            value={teamId}
            onChange={(event) => setTeamId(event.target.value)}
          >
            {TEAMS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id === PLAYER_ID ? "Your team" : t.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => download(run)}
        >
          Download as CSV
        </button>
      </div>
      {other && !sameBatch(run.batch, other.batch) && (
        <p className={styles.warning}>
          These two runs did not race the same races, so part of any difference
          comes from that.
        </p>
      )}

      <Measures {...{ run, other, kept }} />
      {other && (
        <p className={styles.note}>
          A real change is larger than luck explains, 19 times out of 20. Run
          more {run.batch.mode} to see smaller ones.
        </p>
      )}

      {bySeason && (
        <>
          <LineChart
            title="Money after each season"
            note="The median of the teams that raced that season, before the winter."
            xName="Season"
            series={[
              { key: "now" as const, label: "This run", stats: bySeason },
              ...(other?.summary.bySeason
                ? [
                    {
                      key: "other" as const,
                      label: other.name,
                      stats: other.summary.bySeason,
                    },
                  ]
                : []),
            ].map(({ stats, ...rest }) => ({
              ...rest,
              points: stats.map((s) => ({
                x: s.season,
                y: s.balance.median / MILLION,
              })),
            }))}
            format={(value) =>
              value === 0 ? "$0" : formatMoney(value * MILLION)
            }
          />
          <MoneyTables stats={bySeason} />
        </>
      )}

      <FinishesChart
        team={teamId === PLAYER_ID ? "your team" : team.name}
        now={run.summary.teams[teamId]}
        other={other?.summary.teams[teamId] ?? null}
        otherName={other?.name ?? ""}
      />

      <div className={styles.tabs} role="group" aria-label="Table">
        {(["teams", "drivers"] as const).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={kind === id}
            onClick={() => setKind(id)}
          >
            {id === "teams" ? "Teams" : "Drivers"}
          </button>
        ))}
      </div>
      <Tallies {...{ kind, run, other }} />
    </section>
  );
}
