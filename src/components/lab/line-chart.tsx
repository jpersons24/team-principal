import type { CSSProperties } from "react";
import styles from "./lab.module.css";

interface Point {
  x: number;
  y: number;
  /** Where the average would be with endless runs, 19 times out of 20. */
  range?: [number, number] | null;
}

interface Series {
  key: "now" | "other";
  label: string;
  points: Point[];
}

interface LineChartProps {
  title: string;
  note: string;
  xName: string;
  series: Series[];
  format: (value: number) => string;
  formatX?: (value: number) => string;
  /** The values that have to be on the chart, such as 0 for a share. */
  include?: number[];
}

/** Round numbers from below the lowest value to above the highest. */
function ticksFor(values: number[]): number[] {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const rough = (high - low || Math.abs(high) || 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].find((n) => n * power >= rough)! * power;
  const first = Math.floor(low / step);
  const last = Math.max(first + 1, Math.ceil(high / step));
  return Array.from({ length: last - first + 1 }, (_, i) =>
    Number(((first + i) * step).toPrecision(12)),
  );
}

/** Room for a dot at both ends, in percent of the width. */
const EDGE = 4;

/** Lines through a few values, each with its numbers on hover or focus. */
export function LineChart({
  title,
  note,
  xName,
  series,
  format,
  formatX = String,
  include = [],
}: LineChartProps) {
  const all = series.flatMap((s) => s.points);
  const xs = [...new Set(all.map((p) => p.x))].sort((a, b) => a - b);
  const ticks = ticksFor([
    ...include,
    ...all.flatMap((p) => [p.y, ...(p.range ?? [])]),
  ]);
  const [bottom, top] = [ticks[0], ticks.at(-1)!];
  const width = xs.at(-1)! - xs[0];
  const left = (x: number) =>
    width === 0 ? 50 : EDGE + ((x - xs[0]) / width) * (100 - 2 * EDGE);
  const up = (y: number) => ((y - bottom) / (top - bottom)) * 100;

  return (
    <figure className={styles.figure}>
      <figcaption>
        <h3>{title}</h3>
        <p className={styles.note}>{note}</p>
      </figcaption>
      {series.length > 1 && (
        <ul className={styles.legend}>
          {series.map((s) => (
            <li key={s.key} data-series={s.key}>
              {s.label}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.lines}>
        <div className={styles.lineAxis} aria-hidden>
          {ticks.map((tick) => (
            <span key={tick} style={{ bottom: `${up(tick)}%` }}>
              {format(tick)}
            </span>
          ))}
          {/* Takes up the width that the longest label needs. */}
          <b>{format(ticks.reduce((a, b) => longest(a, b, format)))}</b>
        </div>
        <div className={styles.linePlot}>
          {ticks.map((tick) => (
            <span
              key={tick}
              className={styles.grid}
              data-zero={tick === 0 || undefined}
              style={{ bottom: `${up(tick)}%` }}
            />
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {series.map((s) => (
              <polyline
                key={s.key}
                data-series={s.key}
                points={s.points
                  .map((p) => `${left(p.x)},${100 - up(p.y)}`)
                  .join(" ")}
              />
            ))}
          </svg>
          <ol>
            {xs.map((x, i) => {
              const here = series.flatMap(({ points, ...s }) => {
                const point = points.find((p) => p.x === x);
                return point ? [{ ...s, ...point }] : [];
              });
              const textFor = (p: Point) =>
                p.range
                  ? `${format(p.y)} (${format(p.range[0])} to ${format(p.range[1])})`
                  : format(p.y);
              // Halfway to the neighbors, so that the whole plot responds.
              const from = i === 0 ? 0 : (left(xs[i - 1]) + left(x)) / 2;
              const to =
                i === xs.length - 1 ? 100 : (left(x) + left(xs[i + 1])) / 2;
              return (
                <li
                  key={x}
                  tabIndex={0}
                  aria-label={`${xName} ${formatX(x)}. ${here.map((p) => `${p.label}: ${textFor(p)}`).join(". ")}`}
                  data-side={
                    left(x) < 35 ? "left" : left(x) > 65 ? "right" : undefined
                  }
                  style={
                    {
                      left: `${from}%`,
                      width: `${to - from}%`,
                      "--at": `${((left(x) - from) / (to - from)) * 100}%`,
                    } as CSSProperties
                  }
                >
                  {here.map((p) => (
                    <span key={p.key} data-series={p.key}>
                      {p.range && (
                        <i
                          className={styles.range}
                          style={{
                            bottom: `${up(p.range[0])}%`,
                            height: `${up(p.range[1]) - up(p.range[0])}%`,
                          }}
                        />
                      )}
                      <i
                        className={styles.dot}
                        style={{ bottom: `${up(p.y)}%` }}
                      />
                    </span>
                  ))}
                  <span className={styles.lineTick} aria-hidden>
                    {formatX(x)}
                  </span>
                  <div className={styles.tooltip} aria-hidden>
                    <b>
                      {xName} {formatX(x)}
                    </b>
                    {here.map((p) => (
                      <span key={p.key} data-series={p.key}>
                        <b>{textFor(p)}</b> {series.length > 1 && p.label}
                      </span>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </figure>
  );
}

const longest = (a: number, b: number, format: (value: number) => string) =>
  format(b).length > format(a).length ? b : a;
