import type { WeatherOutlook } from "@/game/weather-outlook";
import type { RacePlan } from "@/sim/types";
import styles from "./race.module.css";
import { TIRE_LABELS } from "./tire";

interface Segment {
  /** Picks the color. */
  look: string;
  label: string;
  endLap: number;
}

const TRACK_LABELS = { wet: "Soaked", intermediate: "Damp", slicks: "Dry" };

function Row({
  name,
  segments,
  laps,
}: {
  name: string;
  segments: Segment[];
  laps: number;
}) {
  return (
    <li>
      <span className={styles.rowName}>{name}</span>
      <span className={styles.rowBar}>
        {segments.map(({ look, label, endLap }, i) => {
          const from = segments[i - 1]?.endLap ?? 0;
          const range = `${label}, laps ${from + 1} to ${endLap}`;
          return (
            <span
              key={endLap}
              data-look={look}
              title={range}
              style={{
                left: `${(from / laps) * 100}%`,
                width: `${((endLap - from) / laps) * 100}%`,
              }}
            >
              <span aria-hidden>{label}</span>
              <span className={styles.hidden}>{range}</span>
            </span>
          );
        })}
      </span>
    </li>
  );
}

/** The expected weather and each driver's tires, lined up lap by lap. */
export function RaceTimeline({
  outlook,
  laps,
  plans,
  pinned,
}: {
  outlook: WeatherOutlook;
  laps: number;
  plans: { id: string; name: string; plan: RacePlan }[];
  /** Stays in view on large screens, for judging edits. */
  pinned: boolean;
}) {
  const { sky, rainUntil, chanceOfRain, phases } = outlook;
  const rain: Segment[] = [];
  if (rainUntil > 0) rain.push({ look: "rain", label: sky, endLap: rainUntil });
  if (rainUntil < laps) {
    const label =
      chanceOfRain === null ? "No rain" : `${chanceOfRain}% chance of rain`;
    rain.push({
      look: chanceOfRain === null ? "clear" : "chance",
      label,
      endLap: laps,
    });
  }
  // Every 10 laps, but not right next to the last one.
  const ticks = Array.from({ length: Math.ceil(laps / 10) }, (_, i) => i * 10)
    .slice(1)
    .filter((lap) => laps - lap >= 7);

  return (
    <div className={styles.timeline} data-pinned={pinned || undefined}>
      <h3>Weather and tires over the race</h3>
      <div className={styles.timelineRows}>
        <span className={styles.lapName} aria-hidden>
          Lap
        </span>
        <div className={styles.lapLines} aria-hidden>
          {[...ticks, laps].map((lap) => (
            <span key={lap} style={{ left: `${(lap / laps) * 100}%` }}>
              <span>{lap}</span>
            </span>
          ))}
        </div>
        <ul>
          <Row name="Sky" segments={rain} laps={laps} />
          <Row
            name="Track"
            laps={laps}
            segments={phases.map(({ tires, endLap }) => ({
              look: tires,
              label: TRACK_LABELS[tires],
              endLap,
            }))}
          />
          {plans.map(({ id, name, plan }) => (
            <Row
              key={id}
              name={name}
              laps={laps}
              segments={plan.stints.map(({ compound, endLap }) => ({
                look: compound,
                label:
                  compound === "intermediate" ? "Inter" : TIRE_LABELS[compound],
                endLap,
              }))}
            />
          ))}
        </ul>
      </div>
      <p className={styles.muted}>
        {chanceOfRain === null
          ? "This is your strategist’s forecast, so the track may dry sooner or later than shown. If it does, the stops can move with it."
          : "Nobody knows if or when rain will come. If it does, your strategist makes a new plan around it."}
      </p>
    </div>
  );
}
