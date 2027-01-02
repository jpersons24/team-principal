import { ordinal } from "@/components/ordinal";
import type { Tally } from "@/lab/stats";
import styles from "./lab.module.css";

const PLACES = Array.from({ length: 24 }, (_, i) => i + 1);

const shareAt = (tally: Tally, place: number) =>
  (tally.finishes[place - 1] ?? 0) / tally.starts;
const percent = (share: number) =>
  `${(share * 100).toFixed(share > 0 && share < 0.1 ? 1 : 0)}%`;

/** A round number at or above the highest column. */
const topOf = (highest: number) =>
  [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8].find((n) => highest <= n) ?? 1;

export function FinishesChart({
  team,
  now,
  other,
  otherName,
}: {
  team: string;
  now: Tally;
  other: Tally | null;
  otherName: string;
}) {
  const series = [
    { key: "now", label: "This run", tally: now },
    ...(other ? [{ key: "other", label: otherName, tally: other }] : []),
  ];
  const top = topOf(
    Math.max(...series.flatMap((s) => PLACES.map((p) => shareAt(s.tally, p)))),
  );

  return (
    <figure className={styles.figure}>
      <figcaption>
        <h3>Where {team} finished</h3>
        <p className={styles.note}>
          Share of each car’s races by finishing place. Retired cars count at
          the bottom.
        </p>
      </figcaption>
      {other && (
        <ul className={styles.legend}>
          {series.map((s) => (
            <li key={s.key} data-series={s.key}>
              {s.label}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.plot}>
        <div className={styles.axis} aria-hidden>
          <span>{percent(top)}</span>
          <span>{percent(top / 2)}</span>
          <span>0%</span>
        </div>
        <ol className={styles.columns}>
          {PLACES.map((place) => {
            const text = series.map(
              (s) => `${s.label}: ${percent(shareAt(s.tally, place))}`,
            );
            return (
              <li
                key={place}
                tabIndex={0}
                aria-label={`${ordinal(place)}. ${text.join(". ")}`}
              >
                <div className={styles.bars}>
                  {series.map((s) => (
                    <span
                      key={s.key}
                      data-series={s.key}
                      style={{
                        height: `${(shareAt(s.tally, place) / top) * 100}%`,
                      }}
                    />
                  ))}
                </div>
                <span className={styles.tick} aria-hidden>
                  {place}
                </span>
                <div className={styles.tooltip} aria-hidden>
                  <b>{ordinal(place)}</b>
                  {series.map((s) => (
                    <span key={s.key} data-series={s.key}>
                      <b>{percent(shareAt(s.tally, place))}</b> {s.label}
                    </span>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </figure>
  );
}
