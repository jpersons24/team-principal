import { useState } from "react";
import type { LabRun } from "@/db/local-lab";
import { withUnit } from "@/lab/settings";
import {
  METRICS,
  rangeOf,
  type Measure,
  type Metric,
  type MetricId,
} from "@/lab/stats";
import styles from "./lab.module.css";
import { LineChart } from "./line-chart";
import { digits, sizeOf } from "./results";

const show = (metric: Metric, value: number) =>
  metric.percent ? `${(value * 100).toFixed(0)}%` : digits(value);

/** What each value of one setting did, for runs that were started together. */
export function SweepResults({
  runs,
  shown,
  onShow,
}: {
  runs: LabRun[];
  shown: LabRun;
  onShow: (id: string) => void;
}) {
  const metrics: Metric[] = METRICS.filter(({ id }) =>
    runs.every((run) => run.summary.metrics[id]),
  );
  const [picked, setPicked] = useState<MetricId | null>(null);
  const metric = metrics.find((m) => m.id === picked) ?? metrics[0];
  const { label, unit } = shown.sweep!;
  const list = runs.toSorted((a, b) => a.sweep!.value - b.sweep!.value);
  const range = (measure: Measure) => rangeOf(measure, metric.yesNo === true);

  return (
    <section aria-labelledby="sweep-title" className={styles.results}>
      <header>
        <h2 id="sweep-title">{label}: what each value did</h2>
        <p className={styles.note}>
          {sizeOf(shown.batch)} for each value, seed {shown.batch.seed}
        </p>
      </header>
      <div className={styles.filters}>
        <label>
          Show
          <select
            value={metric.id}
            onChange={(event) => setPicked(event.target.value as MetricId)}
          >
            {metrics.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <LineChart
        title={metric.label}
        note="The bars show how far luck can be off, 19 times out of 20."
        xName={label}
        series={[
          {
            key: "now",
            label: metric.label,
            points: list.map((run) => {
              const measure = run.summary.metrics[metric.id]!;
              return {
                x: run.sweep!.value,
                y: measure.mean,
                range: range(measure),
              };
            }),
          },
        ]}
        format={(value) => show(metric, value)}
        formatX={(value) => withUnit(value, unit)}
        include={metric.percent ? [0] : []}
      />
      <div className={styles.scroll}>
        <table className={styles.table}>
          <caption className={styles.hidden}>
            {metric.label} for each value
          </caption>
          <thead>
            <tr>
              <th scope="col">{label}</th>
              <th scope="col">{metric.label}</th>
              <th scope="col">Likely between</th>
              <th scope="col">Full results</th>
            </tr>
          </thead>
          <tbody>
            {list.map((run) => {
              const measure = run.summary.metrics[metric.id]!;
              const likely = range(measure);
              return (
                <tr key={run.id} data-own={run === shown || undefined}>
                  <th scope="row">{withUnit(run.sweep!.value, unit)}</th>
                  <td>
                    <b>{show(metric, measure.mean)}</b>
                  </td>
                  <td>
                    {likely
                      ? likely.map((v) => show(metric, v)).join(" and ")
                      : "Too few to tell"}
                  </td>
                  <td>
                    <button
                      type="button"
                      className={styles.link}
                      disabled={run === shown}
                      onClick={() => onShow(run.id)}
                    >
                      {run === shown ? "Shown below" : "Show"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
